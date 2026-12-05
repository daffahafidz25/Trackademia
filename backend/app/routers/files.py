"""My File: upload + tagging, lampiran dari Tugas, retag, unduh, hapus."""

import mimetypes
import re
import uuid
from urllib.parse import quote
from datetime import UTC, datetime, timedelta, timezone
from pathlib import Path
from typing import Annotated

from fastapi import APIRouter, File, Form, HTTPException, Response, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy import func, or_, select

from ..academic import semester_label
from ..config import settings
from ..deps import DB, CurrentUser, course_by_key
from ..google import client_for
from ..google import drive as gdrive
from ..models import Course, DocType, FileItem, User, aware
from .. import storage, thumbnails
from ..schemas import FileAttachIn, FileOut, FilePatch, FileSource, Model

router = APIRouter(prefix="/api/files", tags=["my file"])

MAX_FILES = 6
EXT_ALIASES = {"jpeg": "jpg", "png": "jpg", "doc": "docx", "ppt": "pptx", "xls": "xlsx", "csv": "xlsx", "txt": "md"}
ALLOWED = {"pdf", "docx", "pptx", "md", "jpg", "xlsx"}


def to_out(f: FileItem) -> FileOut:
    return FileOut(
        id=f.id,
        name=f.name,
        ext=f.ext,
        subject=f.course.key,
        type=f.doc_type,
        size_kb=f.size_kb,
        pages=f.pages,
        semester=f.semester,
        source=FileSource(kind=f.source_kind, task=f.source_task),  # type: ignore[arg-type]
        created_at=aware(f.created_at),
        has_content=bool(f.storage_path),
        drive_link=f.drive_link,
        drive_status=f.drive_status,
    )


def _ext_of(filename: str) -> str:
    raw = Path(filename).suffix.lower().lstrip(".")
    ext = EXT_ALIASES.get(raw, raw)
    if ext not in ALLOWED:
        raise HTTPException(415, f"Format “.{raw or '?'}” belum didukung. Pakai PDF, DOCX, PPTX, gambar, catatan, atau spreadsheet.")
    return ext


def _display_name(filename: str) -> str:
    stem = Path(filename).stem
    return re.sub(r"\s+", "-", stem.strip())[:200] or "Tanpa-nama"


def _safe(part: str) -> str:
    return re.sub(r"[^\w.\- ]+", "_", part).strip() or "_"


def _count_pdf_pages(data: bytes) -> int:
    # exact count from pdfium; a damaged PDF falls back to counting page objects
    return thumbnails.pdf_page_count(data) or max(1, len(re.findall(rb"/Type\s*/Page(?!s)", data)))


def _require_doc_type(db: DB, user: User, name: str) -> None:
    if db.scalar(select(DocType.id).where(DocType.user_id == user.id, DocType.name == name)) is None:
        raise HTTPException(404, f"Tipe dokumen “{name}” tidak ditemukan.")


def _get(db: DB, user: User, file_id: str) -> FileItem:
    f = db.scalar(select(FileItem).where(FileItem.id == file_id, FileItem.user_id == user.id))
    if f is None:
        raise HTTPException(404, "File tidak ditemukan.")
    return f


async def store_uploads(db: DB, user: User, course: Course, doc_type: str, files: list[UploadFile], *, task_id: str | None = None, task_title: str | None = None) -> list[FileItem]:
    """Save uploads under uploads/<user>/<semester>/<matkul>, register them in My File, and copy to Google Drive when
    connected. Shared by My File uploads and task attachments (WBS: lampiran tugas otomatis masuk My File)."""
    semester = semester_label(user.angkatan)
    folder = settings.upload_dir / str(user.id) / _safe(semester) / _safe(course.name)
    limit = settings.max_upload_mb * 1024 * 1024
    created: list[FileItem] = []
    written: list[str] = []
    try:
        for up in files:
            ext = _ext_of(up.filename or "")
            data = await up.read()
            if len(data) > limit:
                raise HTTPException(413, f"“{up.filename}” lebih dari {settings.max_upload_mb} MB.")
            fid = str(uuid.uuid4())
            item = FileItem(
                id=fid,
                user_id=user.id,
                course_id=course.id,
                doc_type=doc_type,
                name=_display_name(up.filename or "file"),
                ext=ext,
                size_kb=max(1, round(len(data) / 1024)),
                pages=_count_pdf_pages(data) if ext == "pdf" else 1,
                semester=semester,
                source_kind="tugas" if task_id else "upload",
                source_task=task_title,
                task_id=task_id,
                mime=up.content_type or mimetypes.guess_type(up.filename or "")[0],
            )
            db.add(item)
            db.flush()  # the row must exist before its bytes (file_blobs references files.id)
            item.storage_path = storage.save(db, item, data, folder / f"{fid}_{_safe(up.filename or 'file')}")
            written.append(item.storage_path)
            created.append(item)
        db.commit()
    except Exception:
        db.rollback()
        storage.discard_disk(written)
        raise
    for item in created:
        db.refresh(item)
    with client_for(db, user, settings.google_drive_scope) as g:
        if g is not None:
            for item in created:
                gdrive.upload(g, db, item)
    return created


def remove_file(db: DB, user: User, f: FileItem) -> None:
    """Delete one file everywhere: local bytes, My File, and (to Trash) its Google Drive copy."""
    with client_for(db, user, settings.google_drive_scope) as g:
        if g is not None:
            gdrive.trash(g, f)
    storage.remove(db, f)
    db.delete(f)
    db.commit()


class CourseCount(Model):
    key: str
    count: int


class FileStats(Model):
    """Numbers on the My File stat cards."""

    total: int
    #: files per course (for the distribution bar), in catalogue order
    per_course: list[CourseCount]
    #: total size of everything stored by Trackademia
    size_kb: int
    #: files that came in as task attachments
    from_task: int
    #: added this week (Senin–Minggu, WIB) and per weekday
    added_week: int
    added_per_day: list[int]


WIB = timezone(timedelta(hours=7))


def file_stats(files: list[FileItem], courses: list[Course], now: datetime) -> FileStats:
    local = now.astimezone(WIB)
    monday = (local - timedelta(days=local.weekday())).replace(hour=0, minute=0, second=0, microsecond=0)
    per_day = [0] * 7
    for f in files:
        created = aware(f.created_at).astimezone(WIB)
        if monday <= created < monday + timedelta(days=7):
            per_day[created.weekday()] += 1
    counts = {c.key: 0 for c in courses}
    for f in files:
        counts[f.course.key] = counts.get(f.course.key, 0) + 1
    return FileStats(
        total=len(files),
        per_course=[CourseCount(key=k, count=n) for k, n in counts.items() if n],
        size_kb=sum(f.size_kb for f in files),
        from_task=sum(1 for f in files if f.source_kind == "tugas"),
        added_week=sum(per_day),
        added_per_day=per_day,
    )


@router.get("/stats", response_model=FileStats, name="Statistik My File")
def stats(db: DB, user: CurrentUser):
    files = list(db.scalars(select(FileItem).where(FileItem.user_id == user.id)).unique())
    courses = list(db.scalars(select(Course).where(Course.user_id == user.id).order_by(Course.position, Course.id)))
    return file_stats(files, courses, datetime.now(UTC))


@router.get("", response_model=list[FileOut])
def list_files(db: DB, user: CurrentUser, subject: str | None = None, type: str | None = None, q: str | None = None, source: str | None = None):
    query = select(FileItem).join(Course).where(FileItem.user_id == user.id)
    if subject:
        query = query.where(Course.key == subject)
    if type:
        query = query.where(FileItem.doc_type == type)
    if source in ("upload", "tugas"):
        query = query.where(FileItem.source_kind == source)
    if q:
        like = f"%{q.lower()}%"
        query = query.where(or_(func.lower(FileItem.name).like(like), func.lower(Course.name).like(like)))
    return [to_out(f) for f in db.scalars(query.order_by(FileItem.created_at.desc())).unique()]


@router.post("", response_model=list[FileOut], status_code=201)
async def upload_files(
    db: DB,
    user: CurrentUser,
    files: Annotated[list[UploadFile], File(description="Maksimal 6 file")],
    subject: Annotated[str, Form()],
    type: Annotated[str, Form()],
):
    """WBS: Klasifikasi & Tagging File Mandiri — pilih file, matkul, tipe → disimpan di Academic Tracker/<semester>/<matkul>."""
    if not files:
        raise HTTPException(400, "Pilih minimal satu file.")
    if len(files) > MAX_FILES:
        raise HTTPException(400, f"Maksimal {MAX_FILES} file sekali upload.")
    course = course_by_key(db, user, subject)
    _require_doc_type(db, user, type)
    created = await store_uploads(db, user, course, type, files)
    return [to_out(f) for f in created]


@router.post("/attach", response_model=FileOut, status_code=201)
def attach_from_task(body: FileAttachIn, db: DB, user: CurrentUser):
    """WBS: Sinkronisasi Otomatis Lampiran Tugas → My File. Dipanggil fitur Tugas (Radit) saat lampiran ditambahkan."""
    course = course_by_key(db, user, body.subject)
    _require_doc_type(db, user, body.type)
    item = FileItem(
        id=str(uuid.uuid4()),
        user_id=user.id,
        course_id=course.id,
        doc_type=body.type,
        name=body.name,
        ext=body.ext,
        size_kb=body.size_kb,
        pages=body.pages,
        semester=semester_label(user.angkatan),
        source_kind="tugas",
        source_task=body.task,
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return to_out(item)


@router.patch("/{file_id}", response_model=FileOut)
def update_file(file_id: str, body: FilePatch, db: DB, user: CurrentUser):
    f = _get(db, user, file_id)
    if body.type is not None:
        _require_doc_type(db, user, body.type)
        f.doc_type = body.type
    old_course = f.course
    if body.subject is not None:
        f.course_id = course_by_key(db, user, body.subject).id
    if body.name is not None:
        f.name = _display_name(body.name)
    db.commit()
    db.refresh(f)
    if f.course_id != old_course.id:
        with client_for(db, user, settings.google_drive_scope) as g:
            if g is not None:
                gdrive.move(g, db, f, old_course)
    return to_out(f)


@router.delete("/{file_id}", status_code=204)
def delete_file(file_id: str, db: DB, user: CurrentUser):
    remove_file(db, user, _get(db, user, file_id))
    return Response(status_code=204)


@router.get("/{file_id}/content")
def download_file(file_id: str, db: DB, user: CurrentUser, inline: bool = False):
    f = _get(db, user, file_id)
    if not storage.has_bytes(db, f):
        raise HTTPException(404, "File ini contoh (demo) — belum ada isi yang bisa diunduh.")
    media_type = f.mime or "application/octet-stream"
    disposition = "inline" if inline else "attachment"
    if not f.storage_path.startswith(storage.DB_PREFIX):
        return FileResponse(f.storage_path, media_type=media_type, filename=f"{f.name}.{f.ext}", content_disposition_type=disposition)
    # stored in the database: same headers as FileResponse (RFC 6266 filename*, so names with é / spaces survive)
    name = f"{f.name}.{f.ext}"
    quoted = quote(name)
    cd = f'{disposition}; filename="{name}"' if quoted == name else f"{disposition}; filename*=utf-8''{quoted}"
    return Response(storage.read(db, f), media_type=media_type, headers={"Content-Disposition": cd})


@router.get("/{file_id}/thumbnail", name="Thumbnail halaman pertama")
def thumbnail(file_id: str, db: DB, user: CurrentUser):
    """Small WebP of the first page for the grid view. 404 = no real preview, the UI keeps its illustration."""
    f = _get(db, user, file_id)
    data = storage.read(db, f) if storage.has_bytes(db, f) else None
    thumb = thumbnails.render(f.ext, data) if data is not None else None
    if thumb is None and f.drive_file_id:
        with client_for(db, user, settings.google_drive_scope) as g:
            if g is not None:
                thumb = thumbnails.from_drive(g, f.drive_file_id)
    if thumb is None:
        raise HTTPException(404, "Belum ada thumbnail untuk file ini.")
    # a file's bytes never change after upload, so the browser may keep the thumbnail
    return Response(thumb, media_type="image/webp", headers={"Cache-Control": "private, max-age=604800"})
