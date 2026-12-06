"""Admin: jadwal kuliah."""

from django.contrib import admin

from core.admin_utils import tone_badge

from .models import ClassSession


@admin.register(ClassSession)
class ClassSessionAdmin(admin.ModelAdmin):
    list_display = ("course_chip", "type", "day", "time", "room", "reminder", "synced", "gcal_linked", "user")
    list_filter = ("day", "type", "synced", "reminder")
    search_fields = ("title", "room", "note", "course__name", "course__full_name", "user__username", "user__name")
    list_select_related = ("course", "user")
    ordering = ("user", "day", "start")
    autocomplete_fields = ("user", "course")
    readonly_fields = ("id", "created_at", "gcal_event_id", "gcal_pending")
    fieldsets = (
        (None, {"fields": ("id", "user", "course", "type")}),
        ("Kegiatan (bukan kuliah)", {"fields": ("title", "tone"), "description": "Diisi hanya bila mata kuliah dikosongkan."}),
        ("Waktu & tempat", {"fields": ("day", "start", "end", "room", "note"), "description": "Mulai & selesai dalam menit dari 00.00 (mis. 08.00 = 480)."}),
        ("Pengingat & Google Calendar", {"fields": ("reminder", "synced", "gcal_event_id", "gcal_pending", "created_at")}),
    )

    @admin.display(description="Mata kuliah / kegiatan", ordering="course__name")
    def course_chip(self, obj: ClassSession) -> str:
        return tone_badge(obj.color, obj.label)

    @admin.display(description="Jam", ordering="start")
    def time(self, obj: ClassSession) -> str:
        return obj.time_range

    @admin.display(description="Di GCal", boolean=True)
    def gcal_linked(self, obj: ClassSession) -> bool:
        return bool(obj.gcal_event_id)
