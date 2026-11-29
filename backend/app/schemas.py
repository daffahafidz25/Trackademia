"""Request/response bodies. JSON uses camelCase to match the Next.js front-end."""

import re
from datetime import datetime
from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel, ConfigDict, Field, field_validator, model_validator
from pydantic.alias_generators import to_camel

#: the 8 curated palette tokens from the Design Brief — custom labels must use one of these
TONES = ("cobalt", "indigo", "violet", "sky", "teal", "emerald", "amber", "rose")
Tone = Literal["cobalt", "indigo", "violet", "sky", "teal", "emerald", "amber", "rose"]
REMINDERS = (0, 10, 15, 30, 60)
EXTS = ("pdf", "docx", "pptx", "md", "jpg", "xlsx")
MAX_NAME = 32


def _clean(v: str) -> str:
    return re.sub(r"\s+", " ", v).strip()


def _label(v: str) -> str:
    v = _clean(v)
    if not v:
        raise ValueError("Nama wajib diisi.")
    if len(v) > MAX_NAME:
        raise ValueError(f"Maksimal {MAX_NAME} karakter.")
    return v


def opt_text(max_len: int):
    """Optional free text: trimmed, empty → None, length-checked."""

    def check(v: str | None) -> str | None:
        if v is None:
            return None
        v = _clean(v)
        if len(v) > max_len:
            raise ValueError(f"Maksimal {max_len} karakter.")
        return v or None

    return Annotated[str | None, AfterValidator(check)]


Label = Annotated[str, AfterValidator(_label)]


class Model(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, from_attributes=True)


# ───────────────────────────── user ─────────────────────────────
class UserOut(Model):
    id: int
    #: identitas SSO UI (tetap, tidak bisa diubah)
    username: str
    name: str
    major: str
    #: username publik pilihan user; None = profil belum di-setup
    handle: str | None = None
    bio: str = ""
    angkatan: int | None = None
    profile_done: bool = False
    #: semester berjalan dari angkatan (None = angkatan belum diisi)
    semester: int | None = None
    #: "Semester 3" (fallback ke SEMESTER env bila angkatan kosong)
    semester_label: str = ""
    #: "Gasal 2026/2027"
    period_label: str = ""

    @field_validator("bio", mode="before")
    @classmethod
    def _bio_none(cls, v):
        return v or ""


RESERVED_HANDLES = frozenset(
    {"admin", "administrator", "api", "app", "auth", "login", "logout", "me", "profil", "profile", "settings",
     "pengaturan", "support", "help", "trackademia", "root", "system", "null", "undefined", "jadwal", "my-file"}
)
_HANDLE_RE = re.compile(r"^[a-z0-9][a-z0-9._]{1,18}[a-z0-9]$")


def _handle(v: str) -> str:
    v = v.strip().lstrip("@").lower()
    if not _HANDLE_RE.fullmatch(v):
        raise ValueError("Username 3–20 karakter: huruf kecil, angka, titik, atau garis bawah (tidak boleh diawali/diakhiri simbol).")
    if ".." in v or "__" in v or "._" in v or "_." in v:
        raise ValueError("Username tidak boleh memuat simbol berurutan.")
    if v in RESERVED_HANDLES:
        raise ValueError("Username ini dicadangkan sistem. Pilih yang lain.")
    return v


Handle = Annotated[str, AfterValidator(_handle)]


def _person_name(v: str) -> str:
    v = _clean(v)
    if not 2 <= len(v) <= 60:
        raise ValueError("Nama 2–60 karakter.")
    return v


class ProfileIn(Model):
    name: Annotated[str, AfterValidator(_person_name)]
    handle: Handle
    bio: opt_text(280) = None
    major: opt_text(120) = None
    angkatan: Annotated[int | None, Field(ge=2000, le=2100)] = None


class HandleCheck(Model):
    handle: str
    available: bool
    reason: str | None = None


# ───────────────────────────── courses ─────────────────────────────
class CourseOut(Model):
    key: str
    name: str
    tone: str
    full_name: str | None = None
    code: str | None = None
    sks: int | None = None
    lecturer: str | None = None
    klass: str | None = None
    is_default: bool = False


class CourseIn(Model):
    #: optional client-proposed slug (lets the UI select the new matkul immediately)
    key: Annotated[str | None, Field(pattern=r"^[a-z0-9][a-z0-9-]{0,63}$")] = None
    name: Label
    tone: Tone
    full_name: opt_text(120) = None
    code: opt_text(32) = None
    sks: Annotated[int | None, Field(ge=1, le=8)] = None
    lecturer: opt_text(120) = None
    klass: opt_text(48) = None


class CoursePatch(Model):
    name: Label | None = None
    tone: Tone | None = None
    full_name: opt_text(120) = None
    code: opt_text(32) = None
    sks: Annotated[int | None, Field(ge=1, le=8)] = None
    lecturer: opt_text(120) = None
    klass: opt_text(48) = None


# ───────────────────────────── labels ─────────────────────────────
class DocTypeOut(Model):
    name: str
    tone: str
    is_default: bool = False


class DocTypeIn(Model):
    name: Label
    tone: Tone


class ClassTypeOut(Model):
    name: str
    is_default: bool = False


class ClassTypeIn(Model):
    name: Label


# ───────────────────────────── files ─────────────────────────────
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


# ───────────────────────────── schedule ─────────────────────────────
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
    day: Annotated[int, Field(ge=0, le=5)]
    start: Annotated[int, Field(ge=0, le=24 * 60)]
    end: Annotated[int, Field(ge=0, le=24 * 60)]
    room: Annotated[str, Field(min_length=1, max_length=120)]
    note: opt_text(500) = None
    reminder: Literal[0, 10, 15, 30, 60] = 15
    synced: bool = True

    @model_validator(mode="after")
    def _order(self):
        self.room = _clean(self.room)
        if not self.room:
            raise ValueError("Ruang wajib diisi.")
        if self.end <= self.start:
            raise ValueError("Jam selesai harus setelah jam mulai.")
        return self


class SessionPatch(Model):
    subject: str | None = None
    type: str | None = None
    day: Annotated[int | None, Field(ge=0, le=5)] = None
    start: Annotated[int | None, Field(ge=0, le=24 * 60)] = None
    end: Annotated[int | None, Field(ge=0, le=24 * 60)] = None
    room: Annotated[str | None, Field(min_length=1, max_length=120)] = None
    note: opt_text(500) = None
    reminder: Literal[0, 10, 15, 30, 60] | None = None
    synced: bool | None = None


class Conflict(Model):
    a: str
    b: str
