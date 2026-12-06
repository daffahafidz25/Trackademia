"""Tugas, pengingat, notifikasi, dashboard bodies."""

from datetime import datetime
from typing import Annotated, Literal

from pydantic import Field, field_validator

from core.schemas import Model


class SubtaskIO(Model):
    id: int | None = None
    title: Annotated[str, Field(min_length=1, max_length=200)]
    done: bool = False

    @field_validator("title")
    @classmethod
    def _strip(cls, v: str) -> str:
        v = " ".join(v.split())
        if not v:
            raise ValueError("Sub-tugas tidak boleh kosong.")
        return v


class AttachmentOut(Model):
    id: str
    name: str
    ext: str
    size_kb: int


class TaskOut(Model):
    id: str
    title: str
    subject: str | None
    level: int
    deadline: datetime
    reminder: bool
    subtasks: list[SubtaskIO]
    attachments: list[AttachmentOut]
    progress: int
    done_at: datetime | None
    created_at: datetime
    #: the next reminder moment for this task under the user's reminder settings (None = no more reminders)
    next_reminder: datetime | None = None


class TaskIn(Model):
    title: Annotated[str, Field(min_length=1, max_length=200)]
    subject: str | None = None
    level: Annotated[int, Field(ge=0, le=2)] = 1
    deadline: datetime
    reminder: bool = True
    subtasks: Annotated[list[SubtaskIO], Field(max_length=50)] = []

    @field_validator("title")
    @classmethod
    def _title(cls, v: str) -> str:
        v = " ".join(v.split())
        if not v:
            raise ValueError("Judul tugas wajib diisi.")
        return v


class ReminderIO(Model):
    #: jam sebelum deadline (72 = H-3, 24 = H-1, 6, plus kustom)
    offsets: Annotated[list[Annotated[int, Field(ge=1, le=24 * 30)]], Field(max_length=10)] = [72, 24, 6]
    daily_time: Annotated[str, Field(pattern=r"^([01]\d|2[0-3]):[0-5]\d$")] = "07:00"
    in_app: bool = True
    browser: bool = False


class NotificationOut(Model):
    id: int
    kind: str
    message: str
    read: bool
    created_at: datetime


class NotificationIn(Model):
    """Events that only the browser knows about (Focus Timer selesai)."""

    kind: Literal["timer"]
    message: Annotated[str, Field(min_length=1, max_length=300)]


class CourseLoad(Model):
    #: course key (front-end looks up name & colour in the shared catalogue)
    key: str
    open: int


class DashboardOut(Model):
    total: int
    open: int
    late: int
    #: open, not late, deadline within the next 7 days
    soon: int
    done: int
    #: finished during the last 7 days
    done_week: int
    #: share of all tasks that are done, 0–100
    done_ratio: int
    #: open tasks per course, busiest first
    per_course: list[CourseLoad]
    #: open tasks without a course
    no_course: int
