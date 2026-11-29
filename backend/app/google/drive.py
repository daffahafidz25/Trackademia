"""Google Drive: auto-folder "Academic Tracker/<semester>/<matkul>" + copy uploaded files (scope drive.file)."""

import json
import mimetypes
from datetime import UTC, datetime
from pathlib import Path

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..models import Course, DriveFolder, FileItem, GoogleAccount
from .client import GoogleClient, GoogleError

FILES_URL = "https://www.googleapis.com/drive/v3/files"
UPLOAD_URL = "https://www.googleapis.com/upload/drive/v3/files"
FOLDER_MIME = "application/vnd.google-apps.folder"
ROOT_NAME = "Academic Tracker"


def _folder_alive(g: GoogleClient, folder_id: str) -> bool:
    res = g.request("GET", f"{FILES_URL}/{folder_id}", params={"fields": "id,trashed"})
    return res.status_code == 200 and not res.json().get("trashed", False)


def _ensure(g: GoogleClient, db: Session, user_id: int, key: str, name: str, parent: str | None) -> str:
    """Return the Drive folder id for `key`, creating it (again) when missing or trashed."""
    row = db.scalar(select(DriveFolder).where(DriveFolder.user_id == user_id, DriveFolder.key == key))
    if row and _folder_alive(g, row.folder_id):
        return row.folder_id
    body = {"name": name, "mimeType": FOLDER_MIME, **({"parents": [parent]} if parent else {})}
    res = g.request("POST", FILES_URL, params={"fields": "id"}, json=body)
    folder_id = res.json()["id"]
    if row:
        row.folder_id = folder_id
    else:
        db.add(DriveFolder(user_id=user_id, key=key, folder_id=folder_id))
    db.commit()
    return folder_id


def root_folder(g: GoogleClient, db: Session, user_id: int) -> str:
    return _ensure(g, db, user_id, "root", ROOT_NAME, None)


def course_folder(g: GoogleClient, db: Session, course: Course, semester: str) -> str:
    """Academic Tracker / <semester> / <matkul> — one matkul folder per semester."""
    root = root_folder(g, db, course.user_id)
    sem = _ensure(g, db, course.user_id, f"sem:{semester}", semester, root)
    return _ensure(g, db, course.user_id, f"course:{semester}:{course.id}", course.name, sem)


def folder_url(folder_id: str) -> str:
    return f"https://drive.google.com/drive/folders/{folder_id}"


def upload(g: GoogleClient, db: Session, item: FileItem) -> None:
    """Copy one stored file to its matkul folder. Demo rows without bytes are skipped."""
    if not item.storage_path or not Path(item.storage_path).exists():
        return
    try:
        parent = course_folder(g, db, item.course, item.semester)
        meta = {"name": f"{item.name}.{item.ext}", "parents": [parent], "appProperties": {"trackademiaFileId": item.id}}
        mime = item.mime or mimetypes.guess_type(f"x.{item.ext}")[0] or "application/octet-stream"
        boundary = "trackademia-boundary"
        body = (
            f"--{boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n{json.dumps(meta)}\r\n"
            f"--{boundary}\r\nContent-Type: {mime}\r\n\r\n"
        ).encode() + Path(item.storage_path).read_bytes() + f"\r\n--{boundary}--".encode()
        res = g.request(
            "POST",
            UPLOAD_URL,
            params={"uploadType": "multipart", "fields": "id,webViewLink"},
            content=body,
            headers={"Content-Type": f"multipart/related; boundary={boundary}"},
        )
        data = res.json()
        item.drive_file_id, item.drive_link, item.drive_status = data["id"], data.get("webViewLink"), "synced"
    except GoogleError:
        item.drive_status = "error"
    db.commit()


def move(g: GoogleClient, db: Session, item: FileItem, old_parent_course: Course) -> None:
    """Matkul file diubah → pindahkan juga di Drive."""
    if not item.drive_file_id:
        return
    try:
        new_parent = course_folder(g, db, item.course, item.semester)
        old_parent = course_folder(g, db, old_parent_course, item.semester)
        g.request("PATCH", f"{FILES_URL}/{item.drive_file_id}", params={"addParents": new_parent, "removeParents": old_parent, "fields": "id"}, json={})
    except GoogleError:
        item.drive_status = "error"
        db.commit()


def trash(g: GoogleClient, item: FileItem) -> None:
    """File dihapus di Trackademia → pindahkan salinannya ke Sampah Drive (masih bisa dipulihkan 30 hari)."""
    if item.drive_file_id:
        try:
            g.request("PATCH", f"{FILES_URL}/{item.drive_file_id}", json={"trashed": True})
        except GoogleError:
            pass


def sync_all(g: GoogleClient, db: Session, acct: GoogleAccount) -> dict:
    """Upload files that are not in Drive yet. Folders are created lazily — only "Academic Tracker" up front, and a
    semester/matkul folder only once a file actually goes there (no empty folders for unused matkul)."""
    root = root_folder(g, db, acct.user_id)
    pending = db.scalars(
        select(FileItem).where(FileItem.user_id == acct.user_id, FileItem.drive_file_id.is_(None), FileItem.storage_path.is_not(None))
    ).unique().all()
    uploaded = failed = 0
    for item in pending:
        upload(g, db, item)
        if item.drive_status == "synced":
            uploaded += 1
        else:
            failed += 1
    acct.drive_synced_at = datetime.now(UTC)
    db.commit()
    folders = db.scalar(select(func.count()).select_from(DriveFolder).where(DriveFolder.user_id == acct.user_id, DriveFolder.key.like("course:%")))
    return {"uploaded": uploaded, "failed": failed, "folders": folders, "rootUrl": folder_url(root)}
