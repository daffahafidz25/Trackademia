"""Jadwal Kuliah: weekly recurring class slots."""

from django.conf import settings
from django.db import models
from django.utils import timezone

from catalog.models import TONE_CHOICES

DAYS = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"]
DAY_CHOICES = list(enumerate(DAYS))
#: `type` of a slot that is not a class (organisasi, les, kerja kelompok, …)
EVENT_TYPE = "Kegiatan"
REMINDER_CHOICES = [(0, "Tanpa pengingat"), (10, "10 menit"), (15, "15 menit"), (30, "30 menit"), (60, "1 jam")]


def hhmm(minutes: int) -> str:
    return f"{minutes // 60:02d}.{minutes % 60:02d}"


class ClassSession(models.Model):
    """Satu slot mingguan: kuliah (punya mata kuliah) atau kegiatan lain (tanpa matkul, nama + warna sendiri)."""

    id = models.CharField(primary_key=True, max_length=36)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="class_sessions")
    #: empty = "Bukan jadwal kuliah" (rapat organisasi, les, …) — then `title` and `tone` describe it
    course = models.ForeignKey("catalog.Course", on_delete=models.PROTECT, null=True, blank=True, related_name="sessions", verbose_name="mata kuliah")
    title = models.CharField("nama kegiatan", max_length=60, blank=True, default="")
    tone = models.CharField("warna kegiatan", max_length=16, null=True, blank=True, choices=TONE_CHOICES)
    #: a kegiatan happens once, on this date (`day` = its weekday); a kuliah has none and repeats every week
    date = models.DateField("tanggal kegiatan", null=True, blank=True)
    #: name of a ClassType of the same user, or EVENT_TYPE for a non-class slot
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
        return f"{self.label} ({self.type}) — {DAYS[self.day]} {self.time_range}"

    @property
    def is_event(self) -> bool:
        return self.course_id is None

    @property
    def label(self) -> str:
        """Short name: the matkul, or the kegiatan's own name."""
        return self.title if self.course is None else self.course.name

    @property
    def full_label(self) -> str:
        """Name for calendars: the matkul's full name, or the kegiatan's name."""
        return self.title if self.course is None else (self.course.full_name or self.course.name)

    @property
    def color(self) -> str:
        return (self.tone or "cobalt") if self.course is None else self.course.tone

    @property
    def summary(self) -> str:
        """Calendar title: "Basis Data (Kuliah)", or just "Rapat BEM" for a kegiatan."""
        return self.full_label if self.is_event else f"{self.full_label} ({self.type})"

    @property
    def time_range(self) -> str:
        return f"{hhmm(self.start)}–{hhmm(self.end)}"

    def overlaps(self, other: "ClassSession") -> bool:
        # two kegiatan on different dates never meet, even on the same weekday
        a, b = getattr(self, "date", None), getattr(other, "date", None)
        if a and b and a != b:
            return False
        return self.day == other.day and self.start < other.end and other.start < self.end
