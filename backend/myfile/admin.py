"""Admin: file My File — with a download button and deletes that also remove the stored bytes."""

import io
from pathlib import Path

from django.contrib import admin, messages
from django.db.models import QuerySet
from django.http import FileResponse, Http404, HttpRequest
from django.urls import path, reverse
from django.utils.html import format_html

from core.admin_utils import human_size, tone_badge

from . import storage
from .models import FileItem


class HasContentFilter(admin.SimpleListFilter):
    title = "isi file"
    parameter_name = "isi"

    def lookups(self, request, model_admin):
        return [("ada", "Ada isi (upload asli)"), ("demo", "Contoh tanpa isi")]

    def queryset(self, request, queryset):
        if self.value() == "ada":
            return queryset.exclude(storage_path__isnull=True).exclude(storage_path="")
        if self.value() == "demo":
            return queryset.filter(storage_path__isnull=True) | queryset.filter(storage_path="")
        return queryset


@admin.register(FileItem)
class FileItemAdmin(admin.ModelAdmin):
    list_display = ("filename", "course_chip", "doc_type", "size", "pages", "source_kind", "drive_status", "user", "created_at", "download")
    list_filter = ("ext", "source_kind", "drive_status", HasContentFilter, "semester", "doc_type")
    search_fields = ("name", "source_task", "course__name", "user__username", "user__name")
    list_select_related = ("course", "user")
    date_hierarchy = "created_at"
    autocomplete_fields = ("user", "course", "task")
    readonly_fields = ("id", "storage_path", "mime", "drive_file_id", "drive_link", "created_at", "download")
    fieldsets = (
        (None, {"fields": ("id", "user", "name", "ext", "course", "doc_type", "semester")}),
        ("Isi", {"fields": ("size_kb", "pages", "mime", "storage_path", "download")}),
        ("Asal", {"fields": ("source_kind", "source_task", "task", "created_at")}),
        ("Google Drive", {"fields": ("drive_status", "drive_file_id", "drive_link")}),
    )

    def get_urls(self):
        view = self.admin_site.admin_view(self.content_view)
        return [path("<str:file_id>/isi/", view, name="myfile_fileitem_content"), *super().get_urls()]

    def content_view(self, request: HttpRequest, file_id: str):
        """Download a file's bytes (staff only, via admin_view)."""
        f = FileItem.objects.filter(id=file_id).first()
        if f is None or not storage.has_bytes(f):
            raise Http404("File ini tidak punya isi.")
        source = io.BytesIO(storage.read(f) or b"") if storage.in_db(f) else Path(f.storage_path).open("rb")
        return FileResponse(source, as_attachment=True, filename=f.filename, content_type=f.mime or "application/octet-stream")

    @admin.display(description="Mata kuliah", ordering="course__name")
    def course_chip(self, obj: FileItem) -> str:
        return tone_badge(obj.course.tone, obj.course.name)

    @admin.display(description="Ukuran", ordering="size_kb")
    def size(self, obj: FileItem) -> str:
        return human_size(obj.size_kb)

    @admin.display(description="Unduh")
    def download(self, obj: FileItem) -> str:
        if not obj.has_content:
            return "contoh"
        return format_html('<a class="button" href="{}">Unduh</a>', reverse("admin:myfile_fileitem_content", args=[obj.id]))

    # deleting from the admin must also forget the stored bytes, exactly like deleting from the app
    def delete_model(self, request: HttpRequest, obj: FileItem) -> None:
        storage.remove(obj)
        super().delete_model(request, obj)

    def delete_queryset(self, request: HttpRequest, queryset: QuerySet[FileItem]) -> None:
        for f in queryset:
            storage.remove(f)
        super().delete_queryset(request, queryset)
        self.message_user(request, "Isi file di penyimpanan ikut dihapus. Salinan di Google Drive milik pengguna tidak disentuh.", messages.INFO)
