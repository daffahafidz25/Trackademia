"""Admin: riwayat sesi fokus."""

from django.contrib import admin

from .models import FocusSession


@admin.register(FocusSession)
class FocusSessionAdmin(admin.ModelAdmin):
    list_display = ("ended_at", "duration", "task_title", "course_name", "user")
    list_filter = ("course_name",)
    search_fields = ("task_title", "course_name", "user__username", "user__name")
    list_select_related = ("user",)
    date_hierarchy = "ended_at"
    autocomplete_fields = ("user", "task")
    readonly_fields = ("session_key",)

    @admin.display(description="Durasi", ordering="duration_seconds")
    def duration(self, obj: FocusSession) -> str:
        return f"{obj.duration_seconds // 60} menit"
