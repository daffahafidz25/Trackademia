"""Admin: tugas (with sub-tugas inline), pengaturan pengingat, notifikasi."""

from django.contrib import admin, messages
from django.db.models import QuerySet
from django.http import HttpRequest
from django.utils import timezone

from core.admin_utils import progress_bar, tone_badge
from core.timeutil import aware

from .models import Notification, ReminderSettings, Subtask, Task


class SubtaskInline(admin.TabularInline):
    model = Subtask
    extra = 0
    fields = ("position", "title", "done")
    ordering = ("position",)


class StatusFilter(admin.SimpleListFilter):
    title = "status"
    parameter_name = "status"

    def lookups(self, request, model_admin):
        return [("berjalan", "Berjalan"), ("terlambat", "Terlambat"), ("selesai", "Selesai")]

    def queryset(self, request, queryset):
        now = timezone.now()
        if self.value() == "selesai":
            return queryset.filter(done_at__isnull=False)
        if self.value() == "terlambat":
            return queryset.filter(done_at__isnull=True, deadline__lt=now)
        if self.value() == "berjalan":
            return queryset.filter(done_at__isnull=True, deadline__gte=now)
        return queryset


@admin.register(Task)
class TaskAdmin(admin.ModelAdmin):
    list_display = ("title", "course_chip", "level", "deadline", "progress_display", "status", "reminder", "user")
    list_filter = (StatusFilter, "level", "reminder", ("course", admin.RelatedOnlyFieldListFilter))
    search_fields = ("title", "course__name", "user__username", "user__name")
    list_select_related = ("course", "user")
    date_hierarchy = "deadline"
    autocomplete_fields = ("user", "course")
    readonly_fields = ("id", "created_at", "done_at", "gcal_event_id", "gcal_pending")
    inlines = (SubtaskInline,)
    actions = ("mark_done", "mark_open")
    fieldsets = (
        (None, {"fields": ("id", "user", "title", "description", "course", "level")}),
        ("Deadline & pengingat", {"fields": ("deadline", "reminder", "done_at")}),
        ("Google Calendar", {"fields": ("gcal_event_id", "gcal_pending", "created_at"), "classes": ("collapse",)}),
    )

    def get_queryset(self, request: HttpRequest) -> QuerySet[Task]:
        return super().get_queryset(request).prefetch_related("subtasks")

    @admin.display(description="Mata kuliah", ordering="course__name")
    def course_chip(self, obj: Task) -> str:
        return tone_badge(obj.course.tone, obj.course.name) if obj.course else "—"

    @admin.display(description="Progres")
    def progress_display(self, obj: Task) -> str:
        return progress_bar(obj.progress)

    @admin.display(description="Status")
    def status(self, obj: Task) -> str:
        if obj.done_at:
            return "Selesai"
        return "Terlambat" if aware(obj.deadline) < timezone.now() else "Berjalan"

    @admin.action(description="Tandai selesai (semua sub-tugas dicentang)")
    def mark_done(self, request: HttpRequest, queryset: QuerySet[Task]) -> None:
        Subtask.objects.filter(task__in=queryset).update(done=True)
        n = queryset.filter(done_at__isnull=True).update(done_at=timezone.now())
        self.message_user(request, f"{n} tugas ditandai selesai.", messages.SUCCESS)

    @admin.action(description="Buka lagi (hapus tanda selesai)")
    def mark_open(self, request: HttpRequest, queryset: QuerySet[Task]) -> None:
        n = queryset.update(done_at=None)
        self.message_user(request, f"{n} tugas dibuka lagi. Centang sub-tugas tidak diubah.", messages.SUCCESS)


@admin.register(ReminderSettings)
class ReminderSettingsAdmin(admin.ModelAdmin):
    list_display = ("user", "offsets_label", "daily_time", "in_app", "browser")
    list_filter = ("in_app", "browser")
    search_fields = ("user__username", "user__name")
    autocomplete_fields = ("user",)

    @admin.display(description="Pengingat")
    def offsets_label(self, obj: ReminderSettings) -> str:
        return ", ".join(f"H-{h // 24}" if h >= 24 and h % 24 == 0 else f"{h} jam" for h in obj.offset_hours) or "—"


@admin.register(Notification)
class NotificationAdmin(admin.ModelAdmin):
    list_display = ("message", "kind", "read", "user", "created_at")
    list_filter = ("kind", "read")
    search_fields = ("message", "user__username", "user__name")
    list_select_related = ("user",)
    date_hierarchy = "created_at"
    readonly_fields = ("key", "created_at")
    autocomplete_fields = ("user",)
    actions = ("mark_read",)

    @admin.action(description="Tandai sudah dibaca")
    def mark_read(self, request: HttpRequest, queryset: QuerySet[Notification]) -> None:
        n = queryset.update(read=True)
        self.message_user(request, f"{n} notifikasi ditandai dibaca.", messages.SUCCESS)
