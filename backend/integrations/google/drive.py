"""Google Drive: auto-folder "Academic Tracker/<semester>/<matkul>" + copy uploaded files (scope drive.file)."""

import json
import mimetypes

from django.utils import timezone

from catalog.models import Course
from myfile import storage
from myfile.models import FileItem

from ..models import DriveFolder, GoogleAccount
from .client import GoogleClient, GoogleError

FILES_URL = "https://www.googleapis.com/drive/v3/files"
ABOUT_URL = "https://www.googleapis.com/drive/v3/about"
#: warn when less than this is left in the student's Google storage (or 95 % is used)
NEAR_FULL_FREE_BYTES = 500 * 1024 * 1024


def near_full(g: GoogleClient) -> tuple[bool, int | None]:
    """(almost full?, free MB) of the whole Google account storage (Drive + Gmail + Photos). Only used to warn that new
    copies may fail — the number itself is not shown, since most of it is not Trackademia's. Unlimited → (False, None)."""
    quota = g.request("GET", ABOUT_URL, params={"fields": "storageQuota(limit,usage)"}).json().get("storageQuota", {})
    if not quota.get("limit"):
        return False, None
    limit, usage = int(quota["limit"]), int(quota.get("usage", 0))
    free = max(limit - usage, 0)
    return free < NEAR_FULL_FREE_BYTES or usage >= limit * 0.95, free // (1024 * 1024)
UPLOAD_URL = "https://www.googleapis.com/upload/drive/v3/files"
FOLDER_MIME = "application/vnd.google-apps.folder"
ROOT_NAME = "Academic Tracker"
BOUNDARY = "trackademia-boundary"


def _folder_alive(g: GoogleClient, folder_id: str) -> bool:
    res = g.request("GET", f"{FILES_URL}/{folder_id}", params={"fields": "id,trashed"})
    return res.status_code == 200 and not res.json().get("trashed", False)


def _ensure(g: GoogleClient, user_id: int, key: str, name: str, parent: str | None) -> str:
    """Return the Drive folder id for `key`, creating it (again) when missing or trashed."""
    row = DriveFolder.objects.filter(user_id=user_id, key=key).first()
    if row and _folder_alive(g, row.folder_id):
        return row.folder_id
    body = {"name": name, "mimeType": FOLDER_MIME, **({"parents": [parent]} if parent else {})}
    folder_id = g.request("POST", FILES_URL, params={"fields": "id"}, json=body).json()["id"]
    DriveFolder.objects.update_or_create(user_id=user_id, key=key, defaults={"folder_id": folder_id})
    return folder_id


def root_folder(g: GoogleClient, user_id: int) -> str:
    return _ensure(g, user_id, "root", ROOT_NAME, None)


def course_folder(g: GoogleClient, course: Course, semester: str) -> str:
    """Academic Tracker / <semester> / <matkul> — one matkul folder per semester."""
    root = root_folder(g, course.user_id)
    sem = _ensure(g, course.user_id, f"sem:{semester}", semester, root)
    return _ensure(g, course.user_id, f"course:{semester}:{course.id}", course.name, sem)


def folder_url(folder_id: str) -> str:
    return f"https://drive.google.com/drive/folders/{folder_id}"


def multipart_body(meta: dict, mime: str, data: bytes) -> bytes:
    """Drive "multipart" upload: JSON metadata part + the file bytes in one request."""
    head = f"--{BOUNDARY}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n{json.dumps(meta)}\r\n--{BOUNDARY}\r\nContent-Type: {mime}\r\n\r\n"
    return head.encode() + data + f"\r\n--{BOUNDARY}--".encode()


def upload(g: GoogleClient, item: FileItem) -> None:
    """Copy one stored file to its matkul folder. Demo rows without bytes are skipped."""
    data = storage.read(item)
    if data is None:
        return
    try:
        parent = course_folder(g, item.course, item.semester)
        meta = {"name": item.filename, "parents": [parent], "appProperties": {"trackademiaFileId": item.id}}
        mime = item.mime or mimetypes.guess_type(f"x.{item.ext}")[0] or "application/octet-stream"
        res = g.request(
            "POST",
            UPLOAD_URL,
            params={"uploadType": "multipart", "fields": "id,webViewLink"},
            content=multipart_body(meta, mime, data),
            headers={"Content-Type": f"multipart/related; boundary={BOUNDARY}"},
        )
        out = res.json()
        item.drive_file_id, item.drive_link, item.drive_status = out["id"], out.get("webViewLink"), "synced"
    except GoogleError:
        item.drive_status = "error"
    item.save(update_fields=["drive_file_id", "drive_link", "drive_status"])


def move(g: GoogleClient, item: FileItem, old_course: Course) -> None:
    """Matkul file diubah → pindahkan juga di Drive."""
    if not item.drive_file_id:
        return
    try:
        new_parent = course_folder(g, item.course, item.semester)
        old_parent = course_folder(g, old_course, item.semester)
        g.request("PATCH", f"{FILES_URL}/{item.drive_file_id}", params={"addParents": new_parent, "removeParents": old_parent, "fields": "id"}, json={})
    except GoogleError:
        item.drive_status = "error"
        item.save(update_fields=["drive_status"])


def trash(g: GoogleClient, item: FileItem) -> None:
    """File dihapus di Trackademia → pindahkan salinannya ke Sampah Drive (masih bisa dipulihkan 30 hari)."""
    if item.drive_file_id:
        try:
            g.request("PATCH", f"{FILES_URL}/{item.drive_file_id}", json={"trashed": True})
        except GoogleError:
            pass


def sync_all(g: GoogleClient, acct: GoogleAccount) -> dict:
    """Upload files that are not in Drive yet. Folders are created lazily — only "Academic Tracker" up front, and a
    semester/matkul folder only once a file actually goes there (no empty folders for unused matkul)."""
    root = root_folder(g, acct.user_id)
    pending = FileItem.objects.select_related("course").filter(user_id=acct.user_id, drive_file_id__isnull=True, storage_path__isnull=False).exclude(storage_path="")
    uploaded = failed = 0
    for item in pending:
        upload(g, item)
        if item.drive_status == "synced":
            uploaded += 1
        else:
            failed += 1
    acct.drive_synced_at = timezone.now()
    acct.save(update_fields=["drive_synced_at"])
    folders = DriveFolder.objects.filter(user_id=acct.user_id, key__startswith="course:").count()
    return {"uploaded": uploaded, "failed": failed, "folders": folders, "rootUrl": folder_url(root)}
