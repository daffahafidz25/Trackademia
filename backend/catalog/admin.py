"""Admin: mata kuliah, tipe dokumen, jenis pertemuan."""

from django.contrib import admin
from django.db.models import Count, QuerySet
from django.http import HttpRequest

from core.admin_utils import tone_badge

from .models import ClassType, Course, DocType


@admin.register(Course)
class CourseAdmin(admin.ModelAdmin):
    list_display = ("name", "full_name", "code", "sks", "colour", "user", "session_count", "task_count", "file_count", "is_default")
    list_filter = ("tone", "is_default", "sks", ("deleted_at", admin.EmptyFieldListFilter))
    search_fields = ("name", "full_name", "code", "lecturer", "key", "user__username", "user__name")
    list_select_related = ("user",)
    autocomplete_fields = ("user",)
    readonly_fields = ("created_at",)
    fieldsets = (
        (None, {"fields": ("user", "key", "name", "tone")}),
        ("Detail", {"fields": ("full_name", "code", "sks", "lecturer", "klass", "room")}),
        ("Urutan & asal", {"fields": ("position", "is_default", "created_at", "deleted_at")}),
    )

    def get_queryset(self, request: HttpRequest) -> QuerySet[Course]:
        return super().get_queryset(request).annotate(
            n_sessions=Count("sessions", distinct=True), n_tasks=Count("tasks", distinct=True), n_files=Count("files", distinct=True)
        )

    @admin.display(description="Warna", ordering="tone")
    def colour(self, obj: Course) -> str:
        return tone_badge(obj.tone)

    @admin.display(description="Jadwal", ordering="n_sessions")
    def session_count(self, obj: Course) -> int:
        return obj.n_sessions

    @admin.display(description="Tugas", ordering="n_tasks")
    def task_count(self, obj: Course) -> int:
        return obj.n_tasks

    @admin.display(description="File", ordering="n_files")
    def file_count(self, obj: Course) -> int:
        return obj.n_files


@admin.register(DocType)
class DocTypeAdmin(admin.ModelAdmin):
    list_display = ("name", "colour", "user", "is_default", "position")
    list_filter = ("tone", "is_default")
    search_fields = ("name", "user__username", "user__name")
    list_select_related = ("user",)
    autocomplete_fields = ("user",)

    @admin.display(description="Warna", ordering="tone")
    def colour(self, obj: DocType) -> str:
        return tone_badge(obj.tone)


@admin.register(ClassType)
class ClassTypeAdmin(admin.ModelAdmin):
    list_display = ("name", "user", "is_default", "position")
    list_filter = ("is_default",)
    search_fields = ("name", "user__username", "user__name")
    list_select_related = ("user",)
    autocomplete_fields = ("user",)
