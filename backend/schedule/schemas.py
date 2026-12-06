"""Jadwal Kuliah bodies."""

from datetime import date as Date
from typing import Annotated, Literal

from pydantic import Field, model_validator

from core.schemas import Model, Tone, clean, opt_text

Day = Annotated[int, Field(ge=0, le=6)]  # 0 = Senin … 6 = Minggu
Minute = Annotated[int, Field(ge=0, le=24 * 60)]
Reminder = Literal[0, 10, 15, 30, 60]


class SessionOut(Model):
    id: str
    #: matkul key, or None for "Bukan jadwal kuliah"
    subject: str | None
    #: name + color of a kegiatan (None for a class)
    title: str | None = None
    tone: Tone | None = None
    #: tanggal kegiatan sekali; None = berulang tiap minggu (kuliah, atau kegiatan mingguan)
    date: Date | None = None
    type: str
    day: int
    start: int
    end: int
    room: str
    note: str | None = None
    reminder: int
    synced: bool
    #: sudah ada acaranya di Google Calendar
    gcal_linked: bool = False


class SessionIn(Model):
    """A class (`subject` = matkul key, `type` = jenis pertemuan) or, with `subject` empty, a kegiatan that needs
    a `title`; its `tone` defaults to cobalt and its `type` is always "Kegiatan"."""

    subject: str | None = None
    title: opt_text(60) = None
    tone: Tone | None = None
    #: kegiatan: the one date it happens on (`day` is then taken from it); None = kegiatan berulang tiap minggu
    date: Date | None = None
    type: str = "Kuliah"
    day: Day
    start: Minute
    end: Minute
    room: Annotated[str, Field(min_length=1, max_length=120)]
    note: opt_text(500) = None
    reminder: Reminder = 15
    synced: bool = True

    @model_validator(mode="after")
    def _order(self):
        self.room = clean(self.room)
        if not self.room:
            raise ValueError("Ruang wajib diisi.")
        if self.end <= self.start:
            raise ValueError("Jam selesai harus setelah jam mulai.")
        if self.subject:
            self.title = self.tone = self.date = None
        else:
            if self.date is not None:  # sekali, on its date; without one it repeats every week on `day`
                self.day = self.date.weekday()
            self.subject = None
            self.title = clean(self.title or "")
            if not self.title:
                raise ValueError("Isi nama kegiatan, atau pilih mata kuliah.")
            self.tone = self.tone or "cobalt"
        return self


class SessionPatch(Model):
    """Partial update. Switching between kuliah and kegiatan goes through PUT (the edit form)."""

    subject: str | None = None
    title: Annotated[str | None, Field(min_length=1, max_length=60)] = None
    tone: Tone | None = None
    date: Date | None = None
    type: str | None = None
    day: Day | None = None
    start: Minute | None = None
    end: Minute | None = None
    room: Annotated[str | None, Field(min_length=1, max_length=120)] = None
    note: opt_text(500) = None
    reminder: Reminder | None = None
    synced: bool | None = None


class Conflict(Model):
    a: str
    b: str


class CourseSks(Model):
    key: str
    sks: int


class ScheduleStats(Model):
    """Numbers on the Jadwal Kuliah stat cards."""

    #: courses that have at least one session, in schedule order (for the SKS bar)
    courses: list[CourseSks]
    sks: int
    #: classes per week, split into Kuliah vs everything else (praktikum, tutorial, …)
    count: int
    kuliah: int
    other: int
    #: "Bukan jadwal kuliah" slots per week (not in count/SKS/hours)
    events: int = 0
    #: class minutes per day, Senin … Sabtu
    minutes_per_day: list[int]
    hours: float
    #: index of the busiest day (0 = Senin)
    busiest: int
    #: marked for Google Calendar / actually linked to a Google event
    synced: int
    linked: int
    #: pairs of sessions that overlap
    clash_pairs: int
