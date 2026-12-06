"""User & profile bodies."""

import re
from datetime import date, timedelta
from typing import Annotated

from pydantic import AfterValidator, Field, field_validator, model_validator

from core.schemas import Model, clean, opt_text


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
    #: masa perkuliahan (Pengaturan → Akademik) — selalu terisi: tanggal user atau bawaan
    semester_start: date
    semester_end: date
    #: True = user mengisi tanggalnya sendiri
    semester_custom: bool = False

    @field_validator("bio", mode="before")
    @classmethod
    def _bio_none(cls, v):
        return v or ""

    @model_validator(mode="before")
    @classmethod
    def _semester(cls, v):
        if hasattr(v, "semester_dates"):  # a User row → fill the masa perkuliahan from its dates (or the default)
            start, end = v.semester_dates
            return {**{f: getattr(v, f) for f in cls.model_fields if hasattr(v, f) and f not in ("semester_start", "semester_end")},
                    "semester_start": start, "semester_end": end, "semester_custom": v.semester_start is not None}
        return v


RESERVED_HANDLES = frozenset(
    {"admin", "administrator", "api", "app", "auth", "login", "logout", "me", "profil", "profile", "settings",
     "pengaturan", "support", "help", "trackademia", "root", "system", "null", "undefined", "jadwal", "my-file"}
)
_HANDLE_RE = re.compile(r"^[a-z0-9][a-z0-9._]{1,18}[a-z0-9]$")


def check_handle(v: str) -> str:
    v = v.strip().lstrip("@").lower()
    if not _HANDLE_RE.fullmatch(v):
        raise ValueError("Username 3–20 karakter: huruf kecil, angka, titik, atau garis bawah (tidak boleh diawali/diakhiri simbol).")
    if ".." in v or "__" in v or "._" in v or "_." in v:
        raise ValueError("Username tidak boleh memuat simbol berurutan.")
    if v in RESERVED_HANDLES:
        raise ValueError("Username ini dicadangkan sistem. Pilih yang lain.")
    return v


Handle = Annotated[str, AfterValidator(check_handle)]


def _person_name(v: str) -> str:
    v = clean(v)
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


class LogoutOut(Model):
    ok: bool
    sso_logout_url: str


class SemesterIn(Model):
    """Masa perkuliahan. Both empty = back to the default dates."""

    start: date | None = None
    end: date | None = None

    @model_validator(mode="after")
    def _check(self):
        if (self.start is None) != (self.end is None):
            raise ValueError("Isi tanggal mulai dan akhir kuliah, atau kosongkan keduanya.")
        if self.start and self.end:
            if self.end <= self.start:
                raise ValueError("Tanggal akhir kuliah harus setelah tanggal mulai.")
            if self.end - self.start > timedelta(days=366):
                raise ValueError("Masa perkuliahan maksimal 1 tahun.")
            if self.end - self.start < timedelta(days=6):
                raise ValueError("Masa perkuliahan minimal 1 minggu.")
        return self
