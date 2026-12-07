"""Tugas rules: saving, reminders ("H-x"), notifications, Google Calendar mirroring, CSV export, dashboard numbers."""

import csv
import io
from collections import Counter
from datetime import UTC, datetime, timedelta

from django.conf import settings
from django.db import IntegrityError, transaction
from django.db.models import Prefetch, QuerySet
from ninja.errors import HttpError

from accounts.models import User
from catalog.services import course_by_key
from core.timeutil import WIB, aware
from integrations.google import calendar as gcal
from integrations.google import client_for
from integrations.google.client import GoogleError
from myfile.models import FileItem

from .models import LEVELS, Notification, ReminderSettings, Subtask, Task
from .schemas import AttachmentOut, CourseLoad, DashboardOut, SubtaskIO, TaskIn, TaskOut

#: tipe dokumen untuk lampiran tugas di My File
ATTACH_TYPE = ("Tugas", "violet")
#: "soon" on the dashboard = deadline within this window
SOON = timedelta(days=7)
CRLF = "\r\n"  # RFC 4180 line endings
BOM = "﻿"  # lets Excel detect UTF-8
CSV_HEADER = ["Judul", "Deskripsi", "Mata kuliah", "Kesulitan", "Deadline (WIB)", "Progres (%)", "Sub-tugas selesai", "Status"]


def tasks_of(user: User) -> QuerySet[Task]:
    """A user's tasks with everything `to_out` needs, in one go (no query per task)."""
    return (
        Task.objects.filter(user=user)
        .select_related("course")
        .prefetch_related("subtasks", Prefetch("attachments", queryset=FileItem.objects.order_by("created_at")))
        .order_by("deadline")
    )


def get_task(user: User, tid: str) -> Task:
    t = tasks_of(user).filter(id=tid).first()
    if t is None:
        raise HttpError(404, "Tugas tidak ditemukan.")
    return t


def reload(t: Task) -> Task:
    """Fresh copy with relations re-fetched (after sub-tasks or attachments changed)."""
    return tasks_of(t.user).get(id=t.id)


# ───────────────────────────── reminders ─────────────────────────────
def settings_of(user: User) -> ReminderSettings:
    """Created lazily; the dashboard asks for settings and notifications in parallel, so a concurrent insert is fine."""
    rs, _ = ReminderSettings.objects.get_or_create(user=user)
    return rs


def offsets_of(user: User) -> list[int]:
    return settings_of(user).offset_hours


def next_reminder(t: Task, offsets: list[int], now: datetime | None = None) -> datetime | None:
    """Earliest upcoming "H-x" moment for an open task with reminders on, e.g. deadline − 24 h."""
    if not t.reminder or t.done_at is not None:
        return None
    now = now or datetime.now(UTC)
    dl = aware(t.deadline)
    upcoming = [dl - timedelta(hours=h) for h in offsets if dl - timedelta(hours=h) > now]
    return min(upcoming, default=None)


def offset_label(h: int) -> str:
    """72 → "H-3", 6 → "6 jam"."""
    return f"H-{h // 24}" if h >= 24 and h % 24 == 0 else f"{h} jam"


def time_left(delta: timedelta) -> str:
    return f"{delta.days} hari" if delta.days >= 1 else f"{max(1, int(delta.total_seconds() // 3600))} jam"


def notify(user: User, kind: str, message: str, key: str | None = None) -> None:
    """Add an in-app notification. Keyed ones (generated reminders) are created at most once per user."""
    if not key:
        Notification.objects.create(user=user, kind=kind, message=message[:300])
        return
    try:
        with transaction.atomic():  # two requests may generate the same reminder at once — the unique index decides
            Notification.objects.get_or_create(user=user, key=key, defaults={"kind": kind, "message": message[:300]})
    except IntegrityError:
        pass


def generate_reminders(user: User, now: datetime | None = None) -> int:
    """Create due reminder / overdue notifications (idempotent via dedupe keys). Returns how many tasks were checked."""
    now = now or datetime.now(UTC)
    rs = settings_of(user)
    if not rs.in_app:
        return 0
    offs = rs.offset_hours
    open_tasks = list(Task.objects.filter(user=user, done_at__isnull=True))
    for t in open_tasks:
        dl = aware(t.deadline)
        if dl <= now:
            notify(user, "late", f"{t.title} sudah lewat deadline.", f"late:{t.id}")
            continue
        if not t.reminder:
            continue
        due = [h for h in offs if dl - timedelta(hours=h) <= now]
        if due:
            h = min(due)  # only the closest reminder that has passed, so old ones don't pile up
            notify(user, "reminder", f"{t.title}: sisa {time_left(dl - now)} lagi (pengingat {offset_label(h)}).", f"rem:{t.id}:{h}")
    return len(open_tasks)


# ───────────────────────────── tasks ─────────────────────────────
def to_out(t: Task, offsets: list[int] | None = None) -> TaskOut:
    subs = list(t.subtasks.all())
    return TaskOut(
        id=t.id,
        title=t.title,
        description=t.description,
        subject=t.course.key if t.course else None,
        level=t.level,
        deadline=aware(t.deadline),
        reminder=t.reminder,
        subtasks=[SubtaskIO(id=s.id, title=s.title, done=s.done) for s in subs],
        attachments=[AttachmentOut(id=f.id, name=f.name, ext=f.ext, size_kb=f.size_kb) for f in t.attachments.all()],
        progress=t.progress,
        done_at=aware(t.done_at),
        created_at=aware(t.created_at),
        next_reminder=next_reminder(t, offsets) if offsets is not None else None,
    )


def utc(dt: datetime) -> datetime:
    """Stored in UTC; a deadline without an offset is taken as UTC."""
    return (dt if dt.tzinfo else dt.replace(tzinfo=UTC)).astimezone(UTC)


def apply(user: User, t: Task, body: TaskIn) -> None:
    """Copy the form onto the task and replace its sub-tasks (the task must be saved first)."""
    t.title, t.level, t.reminder = body.title, body.level, body.reminder
    t.description = body.description or ""
    t.deadline = utc(body.deadline)
    t.course = course_by_key(user, body.subject) if body.subject else None
    t.save()
    t.subtasks.all().delete()
    Subtask.objects.bulk_create(Subtask(task=t, title=s.title, done=s.done, position=i) for i, s in enumerate(body.subtasks))


def all_done(body: TaskIn) -> bool:
    """With sub-tasks: all of them ticked. Without: the "Tandai selesai" switch."""
    return all(s.done for s in body.subtasks) if body.subtasks else body.done


def sync_task(user: User, t: Task, delete: bool = False) -> None:
    """Mirror the deadline to Google Calendar. Save errors are ignored (retried by the sync button);
    a failed delete is reported so the user does not end up with an orphan event."""
    with client_for(user, settings.GOOGLE_CALENDAR_SCOPE) as g:
        if g is None:
            return
        try:
            if delete:
                gcal.remove_task(g, g.acct, t)
            else:
                gcal.push_task(g, g.acct, t)
        except GoogleError as e:
            if delete:
                raise HttpError(502, "Gagal menghapus agenda Google; coba lagi.") from e


def task_status(t: Task, now: datetime) -> str:
    if t.progress == 100:
        return "Selesai"
    return "Terlambat" if aware(t.deadline) < now else "Berjalan"


def export_csv(tasks: list[Task], now: datetime) -> str:
    """All tasks + progress as CSV (UTF-8 with BOM so Excel reads Indonesian letters correctly)."""
    buf = io.StringIO()
    w = csv.writer(buf, lineterminator=CRLF)
    w.writerow(CSV_HEADER)
    for t in tasks:
        subs = list(t.subtasks.all())
        w.writerow([
            t.title,
            t.description,
            t.course.name if t.course else "",
            LEVELS[t.level],
            aware(t.deadline).astimezone(WIB).strftime("%d/%m/%Y %H.%M"),
            t.progress,
            f"{sum(s.done for s in subs)}/{len(subs)}",
            task_status(t, now),
        ])
    return BOM + buf.getvalue()


# ───────────────────────────── dashboard ─────────────────────────────
def summarize(tasks: list[Task], now: datetime) -> DashboardOut:
    """Dashboard numbers (one source of truth for the web app and the tests)."""
    open_tasks = [t for t in tasks if t.progress < 100]
    late = [t for t in open_tasks if aware(t.deadline) < now]
    soon = [t for t in open_tasks if now <= aware(t.deadline) <= now + SOON]
    done = len(tasks) - len(open_tasks)
    done_week = sum(1 for t in tasks if t.done_at is not None and now - aware(t.done_at) <= SOON)
    loads = Counter(t.course.key for t in open_tasks if t.course)
    return DashboardOut(
        total=len(tasks),
        open=len(open_tasks),
        late=len(late),
        soon=len(soon),
        done=done,
        done_week=done_week,
        done_ratio=round(done / len(tasks) * 100) if tasks else 0,
        per_course=[CourseLoad(key=k, open=n) for k, n in sorted(loads.items(), key=lambda kv: (-kv[1], kv[0]))],
        no_course=sum(1 for t in open_tasks if not t.course),
    )
