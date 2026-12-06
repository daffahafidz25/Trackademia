"""Jadwal Kuliah: CRUD slot mingguan, deteksi bentrok, ekspor iCalendar."""

import os
import uuid
from datetime import UTC, date, datetime, timedelta

from fastapi import APIRouter, HTTPException, Response
from sqlalchemy import select

from ..config import settings
from ..deps import DB, CurrentUser, course_by_key
from ..google import calendar as gcal
from ..google import client_for
from ..google.client import GoogleError
from ..models import ClassSession, ClassType, User
from ..schemas import Conflict, Model, SessionIn, SessionOut, SessionPatch

router = APIRouter(prefix="/api/sessions", tags=["jadwal kuliah"])

SEMESTER_START = settings.semester_start  # Senin minggu ke-1
SEMESTER_WEEKS = settings.semester_weeks
TZ_OFFSET_HOURS = 7  # WIB


def _sync_gcal(db: DB, user: User, s: ClassSession, delete: bool = False) -> None:
    """Mirror one jadwal to Google Calendar when connected. Never blocks saving: Google errors are ignored here
    (the "Google Calendar" sync button reports them)."""
    with client_for(db, user, settings.google_calendar_scope) as g:
        if g is None:
            return
        try:
            if delete:
                gcal.remove(g, g.acct, s)
            else:
                gcal.push(g, g.acct, s)
        except GoogleError:
            pass


def to_out(s: ClassSession) -> SessionOut:
    return SessionOut(id=s.id, subject=s.course.key, type=s.type, day=s.day, start=s.start, end=s.end, room=s.room, note=s.note, reminder=s.reminder, synced=s.synced, gcal_linked=bool(s.gcal_event_id))


def _require_type(db: DB, user: User, name: str) -> None:
    if db.scalar(select(ClassType.id).where(ClassType.user_id == user.id, ClassType.name == name)) is None:
        raise HTTPException(404, f"Jenis pertemuan “{name}” tidak ditemukan.")


def _get(db: DB, user: User, sid: str) -> ClassSession:
    s = db.scalar(select(ClassSession).where(ClassSession.id == sid, ClassSession.user_id == user.id))
    if s is None:
        raise HTTPException(404, "Jadwal tidak ditemukan.")
    return s


def _all(db: DB, user: User) -> list[ClassSession]:
    return list(db.scalars(select(ClassSession).where(ClassSession.user_id == user.id).order_by(ClassSession.day, ClassSession.start)).unique())


@router.get("", response_model=list[SessionOut])
def list_sessions(db: DB, user: CurrentUser):
    return [to_out(s) for s in _all(db, user)]


@router.post("", response_model=SessionOut, status_code=201)
def create_session(body: SessionIn, db: DB, user: CurrentUser):
    course = course_by_key(db, user, body.subject)
    _require_type(db, user, body.type)
    s = ClassSession(id=str(uuid.uuid4()), user_id=user.id, course_id=course.id, **body.model_dump(exclude={"subject"}))
    db.add(s)
    s.gcal_pending = True
    db.commit()
    db.refresh(s)
    _sync_gcal(db, user, s)
    return to_out(s)


@router.put("/{sid}", response_model=SessionOut)
def replace_session(sid: str, body: SessionIn, db: DB, user: CurrentUser):
    s = _get(db, user, sid)
    s.course_id = course_by_key(db, user, body.subject).id
    _require_type(db, user, body.type)
    for k, v in body.model_dump(exclude={"subject"}).items():
        setattr(s, k, v)
    s.gcal_pending = True
    db.commit()
    db.refresh(s)
    _sync_gcal(db, user, s)
    return to_out(s)


@router.patch("/{sid}", response_model=SessionOut)
def update_session(sid: str, body: SessionPatch, db: DB, user: CurrentUser):
    s = _get(db, user, sid)
    data = body.model_dump(exclude_unset=True)
    if "subject" in data:
        s.course_id = course_by_key(db, user, data.pop("subject")).id
    if "type" in data:
        _require_type(db, user, data["type"])
    start, end = data.get("start", s.start), data.get("end", s.end)
    if end <= start:
        raise HTTPException(422, "Jam selesai harus setelah jam mulai.")
    for k, v in data.items():
        setattr(s, k, v)
    s.gcal_pending = True
    db.commit()
    db.refresh(s)
    _sync_gcal(db, user, s)
    return to_out(s)


@router.delete("/{sid}", status_code=204)
def delete_session(sid: str, db: DB, user: CurrentUser):
    s = _get(db, user, sid)
    _sync_gcal(db, user, s, delete=True)
    db.delete(s)
    db.commit()
    return Response(status_code=204)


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


def _clash_pairs(items: list[ClassSession]) -> list[tuple[ClassSession, ClassSession]]:
    return [(a, b) for i, a in enumerate(items) for b in items[i + 1 :] if a.day == b.day and a.start < b.end and b.start < a.end]


def schedule_stats(items: list[ClassSession]) -> ScheduleStats:
    seen: dict[str, int] = {}
    for s in items:
        seen.setdefault(s.course.key, s.course.sks or 0)
    per_day = [sum(s.end - s.start for s in items if s.day == d) for d in range(6)]
    return ScheduleStats(
        courses=[CourseSks(key=k, sks=v) for k, v in seen.items()],
        sks=sum(seen.values()),
        count=len(items),
        kuliah=sum(1 for s in items if s.type == "Kuliah"),
        other=sum(1 for s in items if s.type != "Kuliah"),
        minutes_per_day=per_day,
        hours=sum(per_day) / 60,
        busiest=per_day.index(max(per_day)),
        synced=sum(1 for s in items if s.synced),
        linked=sum(1 for s in items if s.gcal_event_id),
        clash_pairs=len(_clash_pairs(items)),
    )


@router.get("/stats", response_model=ScheduleStats, name="Statistik jadwal")
def stats(db: DB, user: CurrentUser):
    return schedule_stats(_all(db, user))


@router.get("/conflicts", response_model=list[Conflict], name="Jadwal yang bentrok")
def conflicts(db: DB, user: CurrentUser):
    return [Conflict(a=a.id, b=b.id) for a, b in _clash_pairs(_all(db, user))]


def _ics_escape(text: str) -> str:
    return text.replace("\\", "\\\\").replace(",", "\\,").replace(";", "\\;").replace("\n", "\\n")


def _stamp(d: date, minutes: int) -> str:
    return f"{d:%Y%m%d}T{minutes // 60:02d}{minutes % 60:02d}00"


@router.get("/export.ics", response_class=Response, name="Ekspor jadwal (.ics)")
def export_ics(db: DB, user: CurrentUser):
    """Acara berulang mingguan sampai akhir semester (RFC 5545) — bisa diimpor ke Google/Apple Calendar/Outlook."""
    until_local = SEMESTER_START + timedelta(days=SEMESTER_WEEKS * 7 - 1)
    until_utc = datetime(until_local.year, until_local.month, until_local.day, 23, 59, tzinfo=UTC) - timedelta(hours=TZ_OFFSET_HOURS)
    dtstamp = datetime.now(UTC).strftime("%Y%m%dT%H%M%SZ")
    lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Trackademia//Jadwal Kuliah//ID", "CALSCALE:GREGORIAN", "X-WR-CALNAME:Jadwal Kuliah — Trackademia", "X-WR-TIMEZONE:Asia/Jakarta"]
    for s in _all(db, user):
        c = s.course
        first = SEMESTER_START + timedelta(days=s.day)
        desc = " · ".join(x for x in (c.code, c.klass, c.lecturer) if x) + (f"\n{s.note}" if s.note else "")
        lines += [
            "BEGIN:VEVENT",
            f"UID:{s.id}@trackademia",
            f"DTSTAMP:{dtstamp}",
            f"DTSTART;TZID=Asia/Jakarta:{_stamp(first, s.start)}",
            f"DTEND;TZID=Asia/Jakarta:{_stamp(first, s.end)}",
            f"RRULE:FREQ=WEEKLY;UNTIL={until_utc:%Y%m%dT%H%M%SZ}",
            f"SUMMARY:{_ics_escape(f'{c.full_name or c.name} ({s.type})')}",
            f"LOCATION:{_ics_escape(s.room)}",
            f"DESCRIPTION:{_ics_escape(desc)}",
        ]
        if s.reminder:
            lines += ["BEGIN:VALARM", "ACTION:DISPLAY", f"DESCRIPTION:{_ics_escape(c.full_name or c.name)}", f"TRIGGER:-PT{s.reminder}M", "END:VALARM"]
        lines.append("END:VEVENT")
    lines.append("END:VCALENDAR")
    return Response("\r\n".join(lines) + "\r\n", media_type="text/calendar; charset=utf-8", headers={"Content-Disposition": 'attachment; filename="jadwal-kuliah-trackademia.ics"'})
