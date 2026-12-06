"""Jadwal Kuliah: weekly recurring class slots."""

from django.conf import settings
from django.db import models
from django.utils import timezone

DAYS = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"]
DAY_CHOICES = list(enumerate(DAYS))
REMINDER_CHOICES = [(0, "Tanpa pengingat"), (10, "10 menit"), (15, "15 menit"), (30, "30 menit"), (60, "1 jam")]


def hhmm(minutes: int) -> str:
    return f"{minutes // 60:02d}.{minutes % 60:02d}"


class ClassSession(models.Model):
    """Satu slot jadwal kuliah yang berulang tiap minggu."""

    id = models.CharField(primary_key=True, max_length=36)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="class_sessions")
    course = models.ForeignKey("catalog.Course", on_delete=models.PROTECT, related_name="sessions", verbose_name="mata kuliah")
    #: name of a ClassType of the same user
    type = models.CharField("jenis", max_length=64)
    #: 0 = Senin … 5 = Sabtu
    day = models.IntegerField("hari", choices=DAY_CHOICES)
    #: minutes from 00:00
    start = models.IntegerField("mulai (menit)")
    end = models.IntegerField("selesai (menit)")
    room = models.CharField("ruang", max_length=120)
    note = models.TextField("catatan", null=True, blank=True)
    reminder = models.IntegerField("pengingat", default=15, choices=REMINDER_CHOICES)
    #: user wants this slot in Google Calendar
    synced = models.BooleanField("sinkron GCal", default=True)
    created_at = models.DateTimeField(default=timezone.now)
    #: id acara berulang di kalender "Trackademia — Jadwal Kuliah" (Google Calendar)
    gcal_event_id = models.CharField(max_length=128, null=True, blank=True)
    #: a local change has not reached Google yet (the next sync pushes it before pulling)
    gcal_pending = models.BooleanField(null=True, blank=True)

    class Meta:
        db_table = "class_sessions"
        ordering = ["day", "start"]
        verbose_name = "jadwal kuliah"
        verbose_name_plural = "jadwal kuliah"

    def __str__(self) -> str:
        return f"{self.course} ({self.type}) — {DAYS[self.day]} {self.time_range}"

    @property
    def time_range(self) -> str:
        return f"{hhmm(self.start)}–{hhmm(self.end)}"

    def overlaps(self, other: "ClassSession") -> bool:
        return self.day == other.day and self.start < other.end and other.start < self.end
