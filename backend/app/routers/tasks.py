"""Tugas (WBS: Task Management + Dashboard + Reminder), pengingat, dan notifikasi."""

import csv
import io
import uuid
from datetime import UTC, datetime, timedelta, timezone
from typing import Annotated, Literal

from fastapi import APIRouter, File, HTTPException, Response, UploadFile
from pydantic import Field, field_validator
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from ..deps import DB, CurrentUser, course_by_key
from ..config import settings
from ..google import client_for, calendar
from ..google.client import GoogleError
from ..models import DocType, FileItem, Notification, ReminderSettings, Subtask, Task, User, aware
from ..schemas import Model
from .files import MAX_FILES, remove_file, store_uploads

router = APIRouter(prefix="/api", tags=["tugas"])

ATTACH_TYPE = ("Tugas", "violet")  # tipe dokumen untuk lampiran tugas di My File
LEVELS = ("Mudah", "Sedang", "Sulit")


# ───────────────────────────── schemas ─────────────────────────────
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
    subtasks: list[SubtaskIO] = []

    @field_validator("title")
    @classmethod
    def _title(cls, v: str) -> str:
        v = " ".join(v.split())
        if not v:
            raise ValueError("Judul tugas wajib diisi.")
        return v


class ReminderIO(Model):
    #: jam sebelum deadline (72 = H-3, 24 = H-1, 6, plus kustom)
    offsets: list[Annotated[int, Field(ge=1, le=24 * 30)]] = [72, 24, 6]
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


# ───────────────────────────── helpers ─────────────────────────────
def next_reminder(t: Task, offsets: list[int], now: datetime | None = None) -> datetime | None:
    """Earliest upcoming "H-x" moment for an open task with reminders on, e.g. deadline − 24 h."""
    if not t.reminder or t.done_at is not None:
        return None
    now = now or datetime.now(UTC)
    dl = aware(t.deadline)
    upcoming = [dl - timedelta(hours=h) for h in offsets if dl - timedelta(hours=h) > now]
    return min(upcoming, default=None)


def to_out(t: Task, offsets: list[int] | None = None) -> TaskOut:
    return TaskOut(
        id=t.id,
        title=t.title,
        subject=t.course.key if t.course else None,
        level=t.level,
        deadline=aware(t.deadline),
        reminder=t.reminder,
        subtasks=[SubtaskIO(id=s.id, title=s.title, done=s.done) for s in t.subtasks],
        attachments=[AttachmentOut(id=f.id, name=f.name, ext=f.ext, size_kb=f.size_kb) for f in t.attachments],
        progress=t.progress,
        done_at=aware(t.done_at),
        created_at=aware(t.created_at),
        next_reminder=next_reminder(t, offsets) if offsets is not None else None,
    )


def _offsets(db: DB, user: User) -> list[int]:
    return offsets_of(settings_of(db, user))


def _get(db: DB, user: User, tid: str) -> Task:
    t = db.scalar(select(Task).where(Task.id == tid, Task.user_id == user.id))
    if t is None:
        raise HTTPException(404, "Tugas tidak ditemukan.")
    return t


def _notify(db: DB, user: User, kind: str, message: str, key: str | None = None) -> None:
    if key and db.scalar(select(Notification.id).where(Notification.user_id == user.id, Notification.key == key)):
        return
    n = Notification(user_id=user.id, kind=kind, message=message[:300], key=key)
    if not key:
        db.add(n)
        return
    # two requests can generate the same keyed reminder at once — the unique (user, key) index decides the winner
    try:
        with db.begin_nested():
            db.add(n)
    except IntegrityError:
        pass


def _apply(db: DB, user: User, t: Task, body: TaskIn) -> None:
    t.title, t.level, t.reminder = body.title, body.level, body.reminder
    # store UTC: SQLite drops the offset, and every reader treats stored datetimes as UTC (see models.aware)
    t.deadline = (body.deadline if body.deadline.tzinfo else body.deadline.replace(tzinfo=UTC)).astimezone(UTC)
    t.course_id = course_by_key(db, user, body.subject).id if body.subject else None
    t.subtasks = [Subtask(title=s.title, done=s.done, position=i) for i, s in enumerate(body.subtasks)]


def settings_of(db: DB, user: User) -> ReminderSettings:
    rs = db.get(ReminderSettings, user.id)
    if rs is not None:
        return rs
    # created lazily; the dashboard asks for settings and notifications in parallel, so tolerate a concurrent insert
    try:
        with db.begin_nested():
            rs = ReminderSettings(user_id=user.id, offsets="72,24,6", daily_time="07:00", in_app=True, browser=False)
            db.add(rs)
        return rs
    except IntegrityError:
        found = db.get(ReminderSettings, user.id, populate_existing=True)
        assert found is not None
        return found


def offsets_of(rs: ReminderSettings) -> list[int]:
    return sorted({int(x) for x in rs.offsets.split(",") if x.strip().isdigit()}, reverse=True)


def _label(h: int) -> str:
    return f"H-{h // 24}" if h >= 24 and h % 24 == 0 else f"{h} jam"


def generate_reminders(db: DB, user: User, now: datetime | None = None) -> None:
    """Create due reminder / overdue notifications (idempotent via dedupe keys)."""
    now = now or datetime.now(UTC)
    rs = settings_of(db, user)
    if not rs.in_app:
        return
    offs = offsets_of(rs)
    for t in db.scalars(select(Task).where(Task.user_id == user.id, Task.done_at.is_(None))).unique():
        dl = aware(t.deadline)
        if dl <= now:
            _notify(db, user, "late", f"{t.title} sudah lewat deadline.", f"late:{t.id}")
            continue
        if not t.reminder:
            continue
        due = [h for h in offs if dl - timedelta(hours=h) <= now]
        if due:
            h = min(due)  # only the closest reminder that has passed, so old ones don't pile up
            left = dl - now
            sisa = f"{left.days} hari" if left.days >= 1 else f"{max(1, int(left.total_seconds() // 3600))} jam"
            _notify(db, user, "reminder", f"{t.title}: sisa {sisa} lagi (pengingat {_label(h)}).", f"rem:{t.id}:{h}")
    db.commit()


def _sync_task(db: DB, user: User, t: Task, delete: bool = False):
    with client_for(db, user, settings.google_calendar_scope) as g:
        if g is None:
            return
        try:
            if delete:
                calendar.remove_task(g, g.acct, t)
            else:
                calendar.push_task(g, g.acct, t)
        except GoogleError:
            if delete:
                raise HTTPException(502, "Gagal menghapus agenda Google; coba lagi.")


# ───────────────────────────── tasks ─────────────────────────────
WIB = timezone(timedelta(hours=7))
CRLF = chr(13) + chr(10)  # RFC 4180 line endings
BOM = chr(0xFEFF)  # lets Excel detect UTF-8
CSV_HEADER = ["Judul", "Mata kuliah", "Kesulitan", "Deadline (WIB)", "Progres (%)", "Sub-tugas selesai", "Status"]


def task_status(t: Task, now: datetime) -> str:
    if t.progress == 100:
        return "Selesai"
    return "Terlambat" if aware(t.deadline) < now else "Berjalan"


@router.get("/tasks/export.csv", response_class=Response, name="Ekspor tugas (.csv)")
def export_tasks_csv(db: DB, user: CurrentUser):
    """Semua tugas + progresnya sebagai CSV (UTF-8 dengan BOM supaya Excel membaca huruf Indonesia dengan benar)."""
    now = datetime.now(UTC)
    buf = io.StringIO()
    w = csv.writer(buf, lineterminator=CRLF)
    w.writerow(CSV_HEADER)
    for t in db.scalars(select(Task).where(Task.user_id == user.id).order_by(Task.deadline)).unique():
        w.writerow([
            t.title,
            t.course.name if t.course else "",
            LEVELS[t.level],
            aware(t.deadline).astimezone(WIB).strftime("%d/%m/%Y %H.%M"),
            t.progress,
            f"{sum(s.done for s in t.subtasks)}/{len(t.subtasks)}",
            task_status(t, now),
        ])
    name = f"trackademia-tugas-{now.astimezone(WIB):%Y-%m-%d}.csv"
    return Response(BOM + buf.getvalue(), media_type="text/csv; charset=utf-8", headers={"Content-Disposition": f'attachment; filename="{name}"'})


@router.get("/tasks", response_model=list[TaskOut])
def list_tasks(db: DB, user: CurrentUser):
    tasks = db.scalars(select(Task).where(Task.user_id == user.id).order_by(Task.deadline)).unique().all()
    offs = _offsets(db, user)
    return [to_out(t, offs) for t in tasks]


@router.post("/tasks", response_model=TaskOut, status_code=201)
def create_task(body: TaskIn, db: DB, user: CurrentUser):
    t = Task(id=str(uuid.uuid4()), user_id=user.id, title=body.title, deadline=body.deadline)
    _apply(db, user, t, body)
    if t.progress == 100:
        t.done_at = datetime.now(UTC)
    db.add(t)
    _notify(db, user, "added", f"Tugas “{t.title}” ditambahkan." + (" Pengingat dijadwalkan." if t.reminder else ""))
    t.gcal_pending = True
    db.commit()
    db.refresh(t)
    _sync_task(db, user, t)
    return to_out(t, _offsets(db, user))


@router.put("/tasks/{tid}", response_model=TaskOut)
def update_task(tid: str, body: TaskIn, db: DB, user: CurrentUser):
    t = _get(db, user, tid)
    was_done = t.done_at is not None
    _apply(db, user, t, body)
    db.flush()
    if t.progress == 100 and not was_done:
        t.done_at = datetime.now(UTC)
        _notify(db, user, "done", f"{t.title} selesai. Kerja bagus!")
    elif t.progress < 100:
        t.done_at = None
    for f in t.attachments:  # keep the "dari tugas" label in My File in sync with the title
        f.source_task = t.title
    t.gcal_pending = True
    db.commit()
    db.refresh(t)
    _sync_task(db, user, t)
    return to_out(t, _offsets(db, user))


@router.delete("/tasks/{tid}", status_code=204)
def delete_task(tid: str, db: DB, user: CurrentUser):
    """Lampiran tetap ada di My File (hanya tautannya ke tugas yang dilepas)."""
    t = _get(db, user, tid)
    _sync_task(db, user, t, delete=True)
    db.delete(t)
    db.commit()
    return Response(status_code=204)


@router.post("/tasks/{tid}/files", response_model=TaskOut, status_code=201)
async def attach_files(tid: str, db: DB, user: CurrentUser, files: Annotated[list[UploadFile], File()]):
    """Lampiran tugas → otomatis tersimpan di My File (matkul tugas, tipe "Tugas") dan Google Drive."""
    t = _get(db, user, tid)
    if t.course is None:
        raise HTTPException(400, "Pilih mata kuliah tugas dulu supaya lampiran masuk ke folder yang tepat.")
    if not files or len(files) > MAX_FILES:
        raise HTTPException(400, f"Lampirkan 1–{MAX_FILES} file.")
    name, tone = ATTACH_TYPE
    if not db.scalar(select(DocType.id).where(DocType.user_id == user.id, DocType.name == name)):
        db.add(DocType(user_id=user.id, name=name, tone=tone, position=99))
        db.commit()
    created = await store_uploads(db, user, t.course, name, files, task_id=t.id, task_title=t.title)
    _notify(db, user, "attach", f"{len(created)} file dilampirkan ke {t.title} — otomatis masuk My File.")
    db.commit()
    db.refresh(t)
    return to_out(t, _offsets(db, user))


@router.delete("/tasks/{tid}/files/{fid}", response_model=TaskOut)
def remove_attachment(tid: str, fid: str, db: DB, user: CurrentUser):
    """Hapus lampiran: file ikut terhapus dari My File (dan masuk Sampah Google Drive)."""
    t = _get(db, user, tid)
    f = db.scalar(select(FileItem).where(FileItem.id == fid, FileItem.user_id == user.id, FileItem.task_id == t.id))
    if f is None:
        raise HTTPException(404, "Lampiran tidak ditemukan.")
    remove_file(db, user, f)
    db.refresh(t)
    return to_out(t, _offsets(db, user))


# ───────────────────────────── reminders ─────────────────────────────
@router.get("/settings/reminders", response_model=ReminderIO)
def get_reminders(db: DB, user: CurrentUser):
    rs = settings_of(db, user)
    db.commit()
    return ReminderIO(offsets=offsets_of(rs), daily_time=rs.daily_time, in_app=rs.in_app, browser=rs.browser)


@router.put("/settings/reminders", response_model=ReminderIO)
def save_reminders(body: ReminderIO, db: DB, user: CurrentUser):
    rs = settings_of(db, user)
    rs.offsets = ",".join(str(h) for h in sorted(set(body.offsets), reverse=True))
    rs.daily_time, rs.in_app, rs.browser = body.daily_time, body.in_app, body.browser
    db.commit()
    return ReminderIO(offsets=offsets_of(rs), daily_time=rs.daily_time, in_app=rs.in_app, browser=rs.browser)


# ───────────────────────────── notifications ─────────────────────────────
@router.get("/notifications", response_model=list[NotificationOut])
def list_notifications(db: DB, user: CurrentUser):
    generate_reminders(db, user)
    rows = db.scalars(select(Notification).where(Notification.user_id == user.id).order_by(Notification.created_at.desc(), Notification.id.desc()).limit(50)).all()
    return [NotificationOut(id=n.id, kind=n.kind, message=n.message, read=n.read, created_at=aware(n.created_at)) for n in rows]


@router.post("/notifications", response_model=NotificationOut, status_code=201)
def add_notification(body: NotificationIn, db: DB, user: CurrentUser):
    n = Notification(user_id=user.id, kind=body.kind, message=body.message)
    db.add(n)
    db.commit()
    return NotificationOut(id=n.id, kind=n.kind, message=n.message, read=n.read, created_at=aware(n.created_at))


@router.post("/notifications/read-all", status_code=204)
def read_all(db: DB, user: CurrentUser):
    db.query(Notification).filter_by(user_id=user.id, read=False).update({Notification.read: True})
    db.commit()
    return Response(status_code=204)


@router.post("/notifications/{nid}/read", status_code=204)
def read_one(nid: int, db: DB, user: CurrentUser):
    n = db.scalar(select(Notification).where(Notification.id == nid, Notification.user_id == user.id))
    if n is None:
        raise HTTPException(404, "Notifikasi tidak ditemukan.")
    n.read = True
    db.commit()
    return Response(status_code=204)


@router.delete("/notifications/{nid}", status_code=204)
def delete_notification(nid: int, db: DB, user: CurrentUser):
    n = db.scalar(select(Notification).where(Notification.id == nid, Notification.user_id == user.id))
    if n is None:
        raise HTTPException(404, "Notifikasi tidak ditemukan.")
    db.delete(n)
    db.commit()
    return Response(status_code=204)
