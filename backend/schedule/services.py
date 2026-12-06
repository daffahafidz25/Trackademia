"""Jadwal Kuliah rules: clashes, stat cards, iCalendar export, Google Calendar mirroring."""

from datetime import UTC, date, datetime, timedelta

from django.conf import settings
from ninja.errors import HttpError

from accounts.models import User
from core.academic import first_weekday, semester_range
from core.timeutil import WIB, utcnow
from integrations.google import calendar as gcal
from integrations.google import client_for
from integrations.google.client import GoogleError

from .models import ClassSession
from .schemas import CourseSks, ScheduleStats, SessionOut

TZ_OFFSET_HOURS = 7  # WIB


def to_out(s: ClassSession) -> SessionOut:
    return SessionOut(id=s.id, subject=s.course.key if s.course else None, title=(s.title or None) if s.is_event else None, tone=s.color if s.is_event else None, date=s.date if s.is_event else None, type=s.type, day=s.day, start=s.start, end=s.end, room=s.room, note=s.note, reminder=s.reminder, synced=s.synced, gcal_linked=bool(s.gcal_event_id))


def sessions_of(user: User) -> list[ClassSession]:
    return list(ClassSession.objects.select_related("course").filter(user=user).order_by("day", "start"))


def get_session(user: User, sid: str) -> ClassSession:
    s = ClassSession.objects.select_related("course").filter(id=sid, user=user).first()
    if s is None:
        raise HttpError(404, "Jadwal tidak ditemukan.")
    return s


def sync_gcal(user: User, s: ClassSession, delete: bool = False) -> None:
    """Mirror one jadwal to Google Calendar when connected. Never blocks saving: Google errors are ignored here
    (the "Google Calendar" sync button reports them)."""
    with client_for(user, settings.GOOGLE_CALENDAR_SCOPE) as g:
        if g is None:
            return
        try:
            if delete:
                gcal.remove(g, g.acct, s)
            else:
                gcal.push(g, g.acct, s)
        except GoogleError:
            pass


def clash_pairs(items: list[ClassSession]) -> list[tuple[ClassSession, ClassSession]]:
    """Every pair of slots on the same day whose times overlap."""
    return [(a, b) for i, a in enumerate(items) for b in items[i + 1 :] if ClassSession.overlaps(a, b)]


def schedule_stats(items: list[ClassSession], today: date | None = None) -> ScheduleStats:
    """Kuliah numbers (SKS, pertemuan, jam) count classes only. One-off kegiatan count only while upcoming; weekly ones always
    (`events`, sync, clashes) — a rapat on top of a lecture is still a clash."""
    today = today or utcnow().astimezone(WIB).date()
    events = [s for s in items if s.course is None and (s.date is None or s.date >= today)]
    items = [s for s in items if s.course is not None]
    every = items + events
    seen: dict[str, int] = {}
    for s in items:
        seen.setdefault(s.course.key, s.course.sks or 0)
    per_day = [sum(s.end - s.start for s in items if s.day == d) for d in range(7)]
    return ScheduleStats(
        courses=[CourseSks(key=k, sks=v) for k, v in seen.items()],
        sks=sum(seen.values()),
        count=len(items),
        kuliah=sum(1 for s in items if s.type == "Kuliah"),
        other=sum(1 for s in items if s.type != "Kuliah"),
        events=len(events),
        minutes_per_day=per_day,
        hours=sum(per_day) / 60,
        busiest=per_day.index(max(per_day)),
        synced=sum(1 for s in every if s.synced),
        linked=sum(1 for s in every if s.gcal_event_id),
        clash_pairs=len(clash_pairs(every)),
    )


# ───────────────────────────── iCalendar (RFC 5545) ─────────────────────────────
def ics_escape(text: str) -> str:
    return text.replace("\\", "\\\\").replace(",", "\\,").replace(";", "\\;").replace("\n", "\\n")


def _stamp(d: date, minutes: int) -> str:
    return f"{d:%Y%m%d}T{minutes // 60:02d}{minutes % 60:02d}00"


def build_ics(items: list[ClassSession], now: datetime | None = None, semester: tuple[date, date] | None = None) -> str:
    """Weekly recurring events over the masa perkuliahan — importable into Google/Apple Calendar/Outlook."""
    start, until_local = semester or semester_range()
    until_utc = datetime(until_local.year, until_local.month, until_local.day, 23, 59, tzinfo=UTC) - timedelta(hours=TZ_OFFSET_HOURS)
    dtstamp = (now or datetime.now(UTC)).strftime("%Y%m%dT%H%M%SZ")
    lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Trackademia//Jadwal Kuliah//ID", "CALSCALE:GREGORIAN", "X-WR-CALNAME:Jadwal Kuliah — Trackademia", "X-WR-TIMEZONE:Asia/Jakarta"]
    for s in items:
        c = s.course
        first = s.date or first_weekday(start, s.day)
        details = " · ".join(x for x in (c.code, c.klass, c.lecturer) if x) if c else ""
        desc = "\n".join(x for x in (details, s.note) if x)
        lines += [
            "BEGIN:VEVENT",
            f"UID:{s.id}@trackademia",
            f"DTSTAMP:{dtstamp}",
            f"DTSTART;TZID=Asia/Jakarta:{_stamp(first, s.start)}",
            f"DTEND;TZID=Asia/Jakarta:{_stamp(first, s.end)}",
        ]
        if not s.date:  # kuliah & kegiatan mingguan repeat weekly over the masa perkuliahan; a dated kegiatan happens once
            lines.append(f"RRULE:FREQ=WEEKLY;UNTIL={until_utc:%Y%m%dT%H%M%SZ}")
        lines += [
            f"SUMMARY:{ics_escape(s.summary)}",
            f"LOCATION:{ics_escape(s.room)}",
            f"DESCRIPTION:{ics_escape(desc)}",
        ]
        if s.reminder:
            lines += ["BEGIN:VALARM", "ACTION:DISPLAY", f"DESCRIPTION:{ics_escape(s.full_label)}", f"TRIGGER:-PT{s.reminder}M", "END:VALARM"]
        lines.append("END:VEVENT")
    lines.append("END:VCALENDAR")
    return "\r\n".join(lines) + "\r\n"
