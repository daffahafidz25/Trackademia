"""Database tables. Every row belongs to a user, so SSO (bagian Dewa) only has to swap `get_current_user`."""

from datetime import UTC, datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base


def utcnow() -> datetime:
    return datetime.now(UTC)


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    #: SSO UI username / NPM — unique identity once SSO is wired
    username: Mapped[str] = mapped_column(String(64), unique=True)
    name: Mapped[str] = mapped_column(String(120))
    major: Mapped[str] = mapped_column(String(120), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    # ── profil (diisi user lewat halaman Profil; semuanya nullable agar DB lama bisa di-ALTER) ──
    #: username publik pilihan user (huruf kecil) — BEDA dari `username` (identitas SSO). None = profil belum di-setup.
    handle: Mapped[str | None] = mapped_column(String(20), unique=True)
    bio: Mapped[str | None] = mapped_column(String(280))
    angkatan: Mapped[int | None] = mapped_column(Integer)

    @property
    def profile_done(self) -> bool:
        return self.handle is not None


class Course(Base):
    """Mata kuliah — shared by My File (folders) and Jadwal Kuliah."""

    __tablename__ = "courses"
    __table_args__ = (UniqueConstraint("user_id", "key"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    #: stable slug used by the front-end (e.g. "basdat", "c-sistem-operasi")
    key: Mapped[str] = mapped_column(String(64))
    name: Mapped[str] = mapped_column(String(64))
    tone: Mapped[str] = mapped_column(String(16))
    full_name: Mapped[str | None] = mapped_column(String(120))
    code: Mapped[str | None] = mapped_column(String(32))
    sks: Mapped[int | None] = mapped_column(Integer)
    lecturer: Mapped[str | None] = mapped_column(String(120))
    klass: Mapped[str | None] = mapped_column(String(48))
    is_default: Mapped[bool] = mapped_column(Boolean, default=False)
    position: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class DocType(Base):
    """Tipe dokumen di My File (Materi, Kuis, …, plus buatan user)."""

    __tablename__ = "doc_types"
    __table_args__ = (UniqueConstraint("user_id", "name"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(64))
    tone: Mapped[str] = mapped_column(String(16))
    is_default: Mapped[bool] = mapped_column(Boolean, default=False)
    position: Mapped[int] = mapped_column(Integer, default=0)


class ClassType(Base):
    """Jenis pertemuan di Jadwal Kuliah (Kuliah, Praktikum, …, plus buatan user)."""

    __tablename__ = "class_types"
    __table_args__ = (UniqueConstraint("user_id", "name"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(64))
    is_default: Mapped[bool] = mapped_column(Boolean, default=False)
    position: Mapped[int] = mapped_column(Integer, default=0)


class FileItem(Base):
    """Dokumen di My File. `storage_path` is empty for demo rows that have no real bytes."""

    __tablename__ = "files"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    course_id: Mapped[int] = mapped_column(ForeignKey("courses.id"), index=True)
    doc_type: Mapped[str] = mapped_column(String(64))
    name: Mapped[str] = mapped_column(String(200))
    ext: Mapped[str] = mapped_column(String(8))
    size_kb: Mapped[int] = mapped_column(Integer)
    pages: Mapped[int] = mapped_column(Integer, default=1)
    semester: Mapped[str] = mapped_column(String(48))
    #: "upload" or "tugas" (lampiran yang tersinkron dari fitur Tugas)
    source_kind: Mapped[str] = mapped_column(String(16), default="upload")
    source_task: Mapped[str | None] = mapped_column(String(200))
    storage_path: Mapped[str | None] = mapped_column(Text)
    mime: Mapped[str | None] = mapped_column(String(120))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)

    course: Mapped[Course] = relationship(lazy="joined")


class ClassSession(Base):
    """Satu slot jadwal kuliah yang berulang tiap minggu."""

    __tablename__ = "class_sessions"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    course_id: Mapped[int] = mapped_column(ForeignKey("courses.id"), index=True)
    type: Mapped[str] = mapped_column(String(64))
    #: 0 = Senin … 5 = Sabtu
    day: Mapped[int] = mapped_column(Integer)
    #: minutes from 00:00
    start: Mapped[int] = mapped_column(Integer)
    end: Mapped[int] = mapped_column(Integer)
    room: Mapped[str] = mapped_column(String(120))
    note: Mapped[str | None] = mapped_column(Text)
    reminder: Mapped[int] = mapped_column(Integer, default=15)
    synced: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    course: Mapped[Course] = relationship(lazy="joined")
