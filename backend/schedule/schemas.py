"""Jadwal Kuliah bodies."""

from typing import Annotated, Literal

from pydantic import Field, model_validator

from core.schemas import Model, clean, opt_text

Day = Annotated[int, Field(ge=0, le=5)]
Minute = Annotated[int, Field(ge=0, le=24 * 60)]
Reminder = Literal[0, 10, 15, 30, 60]


class SessionOut(Model):
    id: str
    subject: str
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
    subject: str
    type: str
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
        return self


class SessionPatch(Model):
    subject: str | None = None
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
    #: sessions per week, split into Kuliah vs everything else
    count: int
    kuliah: int
    other: int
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
