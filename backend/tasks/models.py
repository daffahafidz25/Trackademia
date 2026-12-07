"""Tugas (WBS: Task Management), sub-tugas, pengaturan pengingat, dan notifikasi in-app."""

from django.conf import settings
from django.db import models
from django.utils import timezone

LEVELS = ("Mudah", "Sedang", "Sulit")
LEVEL_CHOICES = list(enumerate(LEVELS))
NOTIF_KINDS = [("reminder", "Pengingat"), ("late", "Terlambat"), ("done", "Selesai"), ("added", "Ditambahkan"), ("attach", "Lampiran"), ("timer", "Focus Timer")]


class Task(models.Model):
    """Tugas kuliah. Progres dihitung dari sub-tugas yang dicentang."""

    id = models.CharField(primary_key=True, max_length=36)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="tasks")
    course = models.ForeignKey("catalog.Course", on_delete=models.PROTECT, null=True, blank=True, related_name="tasks", verbose_name="mata kuliah")
    title = models.CharField("judul", max_length=200)
    #: catatan bebas (opsional), baris baru dipertahankan
    description = models.TextField("deskripsi", blank=True, default="", db_default="")
    #: 0 = Mudah, 1 = Sedang, 2 = Sulit
    level = models.IntegerField("kesulitan", default=1, choices=LEVEL_CHOICES)
    deadline = models.DateTimeField(db_index=True)
    reminder = models.BooleanField("pengingat", default=True)
    gcal_event_id = models.CharField(max_length=128, null=True, blank=True)
    gcal_pending = models.BooleanField(null=True, blank=True)
    done_at = models.DateTimeField("selesai pada", null=True, blank=True)
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = "tasks"
        ordering = ["deadline"]
        verbose_name = "tugas"
        verbose_name_plural = "tugas"

    def __str__(self) -> str:
        return self.title

    @property
    def progress(self) -> int:
        """0–100, from the sub-tasks (uses the prefetched list when there is one). A tugas without sub-tasks is simply
        done (100) or not (0), as marked by the student."""
        subs = list(self.subtasks.all())
        if not subs:
            return 100 if self.done_at else 0
        return round(sum(1 for s in subs if s.done) / len(subs) * 100)

    @property
    def is_done(self) -> bool:
        return self.progress == 100


class Subtask(models.Model):
    task = models.ForeignKey(Task, on_delete=models.CASCADE, related_name="subtasks")
    title = models.CharField("judul", max_length=200)
    done = models.BooleanField("selesai", default=False)
    position = models.IntegerField(default=0)

    class Meta:
        db_table = "subtasks"
        ordering = ["position", "id"]
        verbose_name = "sub-tugas"
        verbose_name_plural = "sub-tugas"

    def __str__(self) -> str:
        return self.title


class ReminderSettings(models.Model):
    """Pengaturan pengingat (WBS: Reminder — H-3, H-1, 6 jam, kustom, jam spesifik). Satu baris per user."""

    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, primary_key=True, related_name="reminder_settings")
    #: jam sebelum deadline, dipisah koma, mis. "72,24,6,2"
    offsets = models.CharField("jam sebelum deadline", max_length=200, default="72,24,6")
    daily_time = models.CharField("jam ringkasan harian", max_length=5, default="07:00")
    in_app = models.BooleanField("notifikasi in-app", default=True)
    browser = models.BooleanField("notifikasi browser", default=False)

    class Meta:
        db_table = "reminder_settings"
        verbose_name = "pengaturan pengingat"
        verbose_name_plural = "pengaturan pengingat"

    def __str__(self) -> str:
        return f"Pengingat {self.user}"

    @property
    def offset_hours(self) -> list[int]:
        """Hours before the deadline, largest first, without duplicates or junk."""
        return sorted({int(x) for x in self.offsets.split(",") if x.strip().isdigit()}, reverse=True)


class Notification(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="notifications")
    kind = models.CharField("jenis", max_length=16, choices=NOTIF_KINDS)
    message = models.CharField("pesan", max_length=300)
    #: dedupe key for generated reminders (e.g. "rem:<task>:24"); None for one-off events
    key = models.CharField(max_length=120, null=True, blank=True)
    read = models.BooleanField("dibaca", default=False)
    created_at = models.DateTimeField(default=timezone.now, db_index=True)

    class Meta:
        db_table = "notifications"
        constraints = [models.UniqueConstraint(fields=["user", "key"], name="uq_notifications_user_key")]
        ordering = ["-created_at", "-id"]
        verbose_name = "notifikasi"
        verbose_name_plural = "notifikasi"

    def __str__(self) -> str:
        return self.message
