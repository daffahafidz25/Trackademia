"""Database tables. Every row belongs to a user, so SSO (bagian Dewa) only has to swap `get_current_user`."""

from datetime import UTC, datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, LargeBinary, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base


def utcnow() -> datetime:
    return datetime.now(UTC)


def aware(dt: datetime | None) -> datetime | None:
    """SQLite returns naive datetimes even for timezone=True columns; values are stored in UTC, so tag them —
    otherwise browsers read them as local time (WIB → "7 jam lalu" for a fresh upload)."""
    return dt.replace(tzinfo=UTC) if dt is not None and dt.tzinfo is None else dt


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

    # ── semester berjalan, dihitung dari angkatan (lihat app/academic.py) ──
    @property
    def semester(self) -> int | None:
        from .academic import semester_number

        return semester_number(self.angkatan)

    @property
    def semester_label(self) -> str:
        from .academic import semester_label

        return semester_label(self.angkatan)

    @property
    def period_label(self) -> str:
        from .academic import period_label

        return period_label()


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
    # ── salinan di Google Drive (kosong bila Drive belum terhubung) ──
    drive_file_id: Mapped[str | None] = mapped_column(String(128))
    drive_link: Mapped[str | None] = mapped_column(Text)
    #: None = belum pernah disinkron, "synced", atau "error"
    drive_status: Mapped[str | None] = mapped_column(String(16))
    #: lampiran dari tugas ini (None = upload biasa / tugas sudah dihapus)
    task_id: Mapped[str | None] = mapped_column(ForeignKey("tasks.id", ondelete="SET NULL"), index=True)

    course: Mapped[Course] = relationship(lazy="joined")



class FileBlob(Base):
    """Isi file upload saat FILE_STORAGE=db (hosting tanpa disk permanen, mis. Vercel). Satu baris per file."""

    __tablename__ = "file_blobs"

    file_id: Mapped[str] = mapped_column(ForeignKey("files.id", ondelete="CASCADE"), primary_key=True)
    data: Mapped[bytes] = mapped_column(LargeBinary)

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
    #: id acara berulang di kalender "Trackademia — Jadwal Kuliah" (Google Calendar)
    gcal_event_id: Mapped[str | None] = mapped_column(String(128))
    gcal_pending: Mapped[bool | None] = mapped_column(Boolean)

    course: Mapped[Course] = relationship(lazy="joined")


class GoogleAccount(Base):
    """Koneksi Google satu user (Drive dan/atau Calendar). Token disimpan terenkripsi (lihat app/google/client.py)."""

    __tablename__ = "google_accounts"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), unique=True)
    email: Mapped[str] = mapped_column(String(200))
    #: scope yang sudah diizinkan user, dipisah spasi
    scopes: Mapped[str] = mapped_column(Text, default="")
    access_token_enc: Mapped[str] = mapped_column(Text)
    refresh_token_enc: Mapped[str | None] = mapped_column(Text)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    #: kalender sekunder "Trackademia — Jadwal Kuliah"
    calendar_id: Mapped[str | None] = mapped_column(String(200))
    drive_synced_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    calendar_synced_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    connected_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class DriveFolder(Base):
    """Folder Drive yang dibuat Trackademia: key "root", "sem:<semester>", atau "course:<id>"."""

    __tablename__ = "drive_folders"
    __table_args__ = (UniqueConstraint("user_id", "key"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    key: Mapped[str] = mapped_column(String(120))
    folder_id: Mapped[str] = mapped_column(String(128))


class Task(Base):
    """Tugas kuliah (WBS: Task Management). Progres dihitung dari subtugas yang dicentang."""

    __tablename__ = "tasks"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    course_id: Mapped[int | None] = mapped_column(ForeignKey("courses.id"), index=True)
    title: Mapped[str] = mapped_column(String(200))
    #: 0 = Mudah, 1 = Sedang, 2 = Sulit
    level: Mapped[int] = mapped_column(Integer, default=1)
    deadline: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    reminder: Mapped[bool] = mapped_column(Boolean, default=True)
    gcal_event_id: Mapped[str | None] = mapped_column(String(128))
    gcal_pending: Mapped[bool | None] = mapped_column(Boolean)
    done_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    course: Mapped[Course | None] = relationship(lazy="joined")
    subtasks: Mapped[list["Subtask"]] = relationship(lazy="selectin", cascade="all, delete-orphan", order_by="Subtask.position")
    attachments: Mapped[list[FileItem]] = relationship(lazy="selectin", foreign_keys=[FileItem.task_id], viewonly=True)

    @property
    def progress(self) -> int:
        if not self.subtasks:
            return 0
        return round(sum(1 for s in self.subtasks if s.done) / len(self.subtasks) * 100)


class Subtask(Base):
    __tablename__ = "subtasks"

    id: Mapped[int] = mapped_column(primary_key=True)
    task_id: Mapped[str] = mapped_column(ForeignKey("tasks.id", ondelete="CASCADE"), index=True)
    title: Mapped[str] = mapped_column(String(200))
    done: Mapped[bool] = mapped_column(Boolean, default=False)
    position: Mapped[int] = mapped_column(Integer, default=0)


class ReminderSettings(Base):
    """Pengaturan pengingat (WBS: Reminder — H-3, H-1, 6 jam, kustom, jam spesifik)."""

    __tablename__ = "reminder_settings"

    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    #: jam sebelum deadline, dipisah koma, mis. "72,24,6,2"
    offsets: Mapped[str] = mapped_column(String(200), default="72,24,6")
    daily_time: Mapped[str] = mapped_column(String(5), default="07:00")
    in_app: Mapped[bool] = mapped_column(Boolean, default=True)
    browser: Mapped[bool] = mapped_column(Boolean, default=False)


class Notification(Base):
    __tablename__ = "notifications"
    __table_args__ = (UniqueConstraint("user_id", "key"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    #: reminder | late | done | added | attach | timer
    kind: Mapped[str] = mapped_column(String(16))
    message: Mapped[str] = mapped_column(String(300))
    #: dedupe key for generated reminders (e.g. "rem:<task>:24"); None for one-off events
    key: Mapped[str | None] = mapped_column(String(120))
    read: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)


class FocusSession(Base):
    """Completed focus session, idempotent per user and client session UUID."""
    __tablename__ = "focus_sessions"
    __table_args__ = (UniqueConstraint("user_id", "session_key"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    session_key: Mapped[str] = mapped_column(String(36))
    task_id: Mapped[str | None] = mapped_column(ForeignKey("tasks.id", ondelete="SET NULL"), index=True)
    task_title: Mapped[str | None] = mapped_column(String(200))
    course_name: Mapped[str | None] = mapped_column(String(120))
    ended_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    duration_seconds: Mapped[int] = mapped_column(Integer)
