"""User & profile bodies."""

import re
from typing import Annotated

from pydantic import AfterValidator, Field, field_validator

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

    @field_validator("bio", mode="before")
    @classmethod
    def _bio_none(cls, v):
        return v or ""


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
