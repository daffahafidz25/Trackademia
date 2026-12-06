"""My File rules: storing uploads, deleting everywhere, filtering, stats. Shared with Tugas (task attachments)."""

import mimetypes
import re
import uuid
from datetime import datetime, timedelta
from pathlib import Path

from django.conf import settings
from django.core.files.uploadedfile import UploadedFile
from django.db import transaction
from django.db.models import Q, QuerySet
from ninja.errors import HttpError

from accounts.models import User
from catalog.models import Course
from core.academic import semester_label
from core.timeutil import WIB, aware, start_of_week_wib
from integrations.google import client_for
from integrations.google import drive as gdrive

from . import storage, thumbnails
from .models import FileItem
from .schemas import CourseCount, FileOut, FileSource, FileStats
from .validation import check_content, ext_of

MAX_FILES = 6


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
        has_content=f.has_content,
        drive_link=f.drive_link,
        drive_status=f.drive_status,
    )


def display_name(filename: str) -> str:
    """"Slide Pertemuan 9.pdf" → "Slide-Pertemuan-9" (what My File shows)."""
    stem = Path(filename).stem
    return re.sub(r"\s+", "-", stem.strip())[:200] or "Tanpa-nama"


def safe_part(part: str) -> str:
    """A string usable as a folder / file name on any OS."""
    return re.sub(r"[^\w.\- ]+", "_", part).strip() or "_"


def count_pdf_pages(data: bytes) -> int:
    # exact count from pdfium; a damaged PDF falls back to counting page objects
    return thumbnails.pdf_page_count(data) or max(1, len(re.findall(rb"/Type\s*/Page(?!s)", data)))


def get_file(user: User, file_id: str) -> FileItem:
    f = FileItem.objects.select_related("course").filter(id=file_id, user=user).first()
    if f is None:
        raise HttpError(404, "File tidak ditemukan.")
    return f


def store_uploads(user: User, course: Course, doc_type: str, files: list[UploadedFile], *, task=None) -> list[FileItem]:
    """Save uploads under uploads/<user>/<semester>/<matkul>, register them in My File, and copy to Google Drive when
    connected. Shared by My File uploads and task attachments (WBS: lampiran tugas otomatis masuk My File)."""
    semester = semester_label(user.angkatan)
    folder = Path(settings.UPLOAD_DIR) / str(user.id) / safe_part(semester) / safe_part(course.name)
    limit = settings.MAX_UPLOAD_MB * 1024 * 1024
    created: list[FileItem] = []
    written: list[str] = []
    try:
        with transaction.atomic():
            for up in files:
                filename = up.name or "file"
                ext = ext_of(filename)
                if up.size is not None and up.size > limit:
                    raise HttpError(413, f"“{filename}” lebih dari {settings.MAX_UPLOAD_MB} MB.")
                data = up.read()
                if len(data) > limit:
                    raise HttpError(413, f"“{filename}” lebih dari {settings.MAX_UPLOAD_MB} MB.")
                check_content(filename, data)
                item = FileItem.objects.create(
                    id=str(uuid.uuid4()),
                    user=user,
                    course=course,
                    doc_type=doc_type,
                    name=display_name(filename),
                    ext=ext,
                    size_kb=max(1, round(len(data) / 1024)),
                    pages=count_pdf_pages(data) if ext == "pdf" else 1,
                    semester=semester,
                    source_kind="tugas" if task else "upload",
                    source_task=task.title if task else None,
                    task=task,
                    mime=up.content_type or mimetypes.guess_type(filename)[0],
                )
                item.storage_path = storage.save(item, data, folder / f"{item.id}_{safe_part(filename)}")
                item.save(update_fields=["storage_path"])
                written.append(item.storage_path)
                created.append(item)
    except Exception:
        storage.discard_disk(written)
        raise
    with client_for(user, settings.GOOGLE_DRIVE_SCOPE) as g:
        if g is not None:
            for item in created:
                gdrive.upload(g, item)
    return created


def remove_file(user: User, f: FileItem) -> None:
    """Delete one file everywhere: its bytes, My File, and (to Trash) its Google Drive copy."""
    with client_for(user, settings.GOOGLE_DRIVE_SCOPE) as g:
        if g is not None:
            gdrive.trash(g, f)
    storage.remove(f)
    f.delete()


def filter_files(user: User, subject: str | None = None, type: str | None = None, q: str | None = None, source: str | None = None) -> QuerySet[FileItem]:
    """My File list with the explorer's filters (matkul, tipe, sumber, kata kunci di nama file atau matkul)."""
    qs = FileItem.objects.select_related("course").filter(user=user)
    if subject:
        qs = qs.filter(course__key=subject)
    if type:
        qs = qs.filter(doc_type=type)
    if source in ("upload", "tugas"):
        qs = qs.filter(source_kind=source)
    if q:
        qs = qs.filter(Q(name__icontains=q) | Q(course__name__icontains=q))
    return qs.order_by("-created_at")


def file_stats(files: list[FileItem], courses: list[Course], now: datetime) -> FileStats:
    monday = start_of_week_wib(now)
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
