"""/api/files — My File: upload + tagging, lampiran dari Tugas, retag, unduh, thumbnail, hapus."""

import io
import uuid
from pathlib import Path

from django.conf import settings
from django.http import FileResponse, HttpRequest, HttpResponse
from django.utils import timezone
from ninja import File, Form, Router, UploadedFile
from ninja.errors import HttpError

from catalog.models import Course
from catalog.services import course_by_key, require_doc_type
from core.academic import semester_label
from core.auth import me
from integrations.google import client_for
from integrations.google import drive as gdrive

from . import storage, thumbnails
from .models import FileItem
from .schemas import FileAttachIn, FileOut, FilePatch, FileStats
from .services import MAX_FILES, display_name, file_stats, filter_files, get_file, remove_file, store_uploads, to_out

router = Router(tags=["my file"], by_alias=True)


@router.get("/stats", response=FileStats, url_name="file_stats")
def stats(request: HttpRequest):
    """Statistik My File (kartu angka di atas explorer)."""
    user = me(request)
    files = list(FileItem.objects.select_related("course").filter(user=user))
    return file_stats(files, list(Course.objects.filter(user=user)), timezone.now())


@router.get("", response=list[FileOut])
def list_files(request: HttpRequest, subject: str | None = None, type: str | None = None, q: str | None = None, source: str | None = None):
    return [to_out(f) for f in filter_files(me(request), subject, type, q, source)]


@router.post("", response={201: list[FileOut]})
def upload_files(request: HttpRequest, files: File[list[UploadedFile]], subject: Form[str], type: Form[str]):
    """WBS: Klasifikasi & Tagging File Mandiri — pilih file, matkul, tipe → Academic Tracker/<semester>/<matkul>."""
    user = me(request)
    if not files:
        raise HttpError(400, "Pilih minimal satu file.")
    if len(files) > MAX_FILES:
        raise HttpError(400, f"Maksimal {MAX_FILES} file sekali upload.")
    course = course_by_key(user, subject)
    require_doc_type(user, type)
    return 201, [to_out(f) for f in store_uploads(user, course, type, files)]


@router.post("/attach", response={201: FileOut})
def attach_from_task(request: HttpRequest, body: FileAttachIn):
    """WBS: Sinkronisasi Otomatis Lampiran Tugas → My File (lampiran tanpa isi, mis. dari prototipe lama)."""
    user = me(request)
    course = course_by_key(user, body.subject)
    require_doc_type(user, body.type)
    item = FileItem.objects.create(
        id=str(uuid.uuid4()),
        user=user,
        course=course,
        doc_type=body.type,
        name=body.name,
        ext=body.ext,
        size_kb=body.size_kb,
        pages=body.pages,
        semester=semester_label(user.angkatan),
        source_kind="tugas",
        source_task=body.task,
    )
    return 201, to_out(item)


@router.patch("/{file_id}", response=FileOut)
def update_file(request: HttpRequest, file_id: str, body: FilePatch):
    user = me(request)
    f = get_file(user, file_id)
    old_course = f.course
    if body.type is not None:
        require_doc_type(user, body.type)
        f.doc_type = body.type
    if body.subject is not None:
        f.course = course_by_key(user, body.subject)
    if body.name is not None:
        f.name = display_name(body.name)
    f.save()
    if f.course_id != old_course.id:  # matkul berubah → pindahkan juga salinannya di Drive
        with client_for(user, settings.GOOGLE_DRIVE_SCOPE) as g:
            if g is not None:
                gdrive.move(g, f, old_course)
    return to_out(f)


@router.delete("/{file_id}", response={204: None})
def delete_file(request: HttpRequest, file_id: str):
    user = me(request)
    remove_file(user, get_file(user, file_id))
    return 204, None


@router.get("/{file_id}/content")
def download_file(request: HttpRequest, file_id: str, inline: bool = False):
    """Isi file (unduh, atau `inline=true` untuk pratinjau di browser)."""
    f = get_file(me(request), file_id)
    if not storage.has_bytes(f):
        raise HttpError(404, "File ini contoh (demo) — belum ada isi yang bisa diunduh.")
    source = io.BytesIO(storage.read(f) or b"") if storage.in_db(f) else Path(f.storage_path).open("rb")
    # FileResponse writes an RFC 6266 Content-Disposition (filename*=utf-8''…), so names with é / spaces survive
    res = FileResponse(source, as_attachment=not inline, filename=f.filename, content_type=f.mime or "application/octet-stream")
    if inline:
        # My File shows PDFs in an <iframe> on the front-end's origin. Django denies every frame by default
        # (X-Frame-Options: DENY); for this preview only the app's own origins may frame it.
        res.xframe_options_exempt = True
        res["Content-Security-Policy"] = "frame-ancestors 'self' " + " ".join(settings.CORS_ALLOWED_ORIGINS)
    return res


@router.get("/{file_id}/thumbnail")
def thumbnail(request: HttpRequest, file_id: str):
    """WebP kecil halaman pertama untuk tampilan grid. 404 = tidak ada pratinjau asli (UI memakai ilustrasi)."""
    user = me(request)
    f = get_file(user, file_id)
    data = storage.read(f) if storage.has_bytes(f) else None
    thumb = thumbnails.render(f.ext, data) if data is not None else None
    if thumb is None and f.drive_file_id:
        with client_for(user, settings.GOOGLE_DRIVE_SCOPE) as g:
            if g is not None:
                thumb = thumbnails.from_drive(g, f.drive_file_id)
    if thumb is None:
        raise HttpError(404, "Belum ada thumbnail untuk file ini.")
    res = HttpResponse(thumb, content_type="image/webp")
    res["Cache-Control"] = "private, max-age=604800"  # a file's bytes never change after upload
    return res
