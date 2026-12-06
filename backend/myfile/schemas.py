"""My File bodies."""

from datetime import datetime
from typing import Annotated, Literal

from pydantic import Field

from core.schemas import Model

EXTS = ("pdf", "docx", "pptx", "md", "jpg", "xlsx")


class FileSource(Model):
    kind: Literal["upload", "tugas"]
    task: str | None = None


class FileOut(Model):
    id: str
    name: str
    ext: str
    subject: str
    type: str
    size_kb: int
    pages: int
    semester: str
    source: FileSource
    created_at: datetime
    has_content: bool
    #: tautan file di Google Drive (None = belum tersalin)
    drive_link: str | None = None
    #: None | "synced" | "error"
    drive_status: str | None = None


class FileAttachIn(Model):
    """Lampiran dari fitur Tugas → otomatis masuk My File (WBS: Sinkronisasi Otomatis Lampiran)."""

    name: Annotated[str, Field(min_length=1, max_length=200)]
    ext: Literal["pdf", "docx", "pptx", "md", "jpg", "xlsx"]
    subject: str
    type: str
    size_kb: Annotated[int, Field(ge=1)]
    pages: Annotated[int, Field(ge=1)] = 1
    task: Annotated[str, Field(min_length=1, max_length=200)]


class FilePatch(Model):
    name: Annotated[str | None, Field(min_length=1, max_length=200)] = None
    subject: str | None = None
    type: str | None = None


class CourseCount(Model):
    key: str
    count: int


class FileStats(Model):
    """Numbers on the My File stat cards."""

    total: int
    #: files per course (for the distribution bar), in catalogue order
    per_course: list[CourseCount]
    #: total size of everything stored by Trackademia
    size_kb: int
    #: files that came in as task attachments
    from_task: int
    #: added this week (Senin–Minggu, WIB) and per weekday
    added_week: int
    added_per_day: list[int]
