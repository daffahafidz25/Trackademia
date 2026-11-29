"""Google Calendar: weekly recurring events in a dedicated "Trackademia — Jadwal Kuliah" calendar, two-way.

Push: every jadwal with `synced=True` becomes one recurring event (RRULE weekly until the end of the semester,
popup reminder = the jadwal's reminder). Pull: if the user drags the event to another time/day or edits the
location in Google Calendar, the jadwal in Trackademia follows. Scope: calendar.app.created (own calendar only).
"""

from datetime import UTC, datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import settings
from ..models import ClassSession, GoogleAccount
from .client import GoogleClient, GoogleError

API = "https://www.googleapis.com/calendar/v3"
CALENDAR_NAME = "Trackademia — Jadwal Kuliah"
TZ_NAME = "Asia/Jakarta"
WIB = timezone(timedelta(hours=7))
#: palette tone → closest Google Calendar event colorId
TONE_COLOR = {"cobalt": "9", "indigo": "1", "violet": "3", "sky": "7", "teal": "2", "emerald": "10", "amber": "5", "rose": "11"}


def ensure_calendar(g: GoogleClient, acct: GoogleAccount) -> str:
    if acct.calendar_id:
        res = g.request("GET", f"{API}/calendars/{acct.calendar_id}")
        if res.status_code == 200:
            return acct.calendar_id
    res = g.request("POST", f"{API}/calendars", json={"summary": CALENDAR_NAME, "timeZone": TZ_NAME, "description": "Jadwal kuliah yang dikelola Trackademia."})
    acct.calendar_id = res.json()["id"]
    g.db.commit()
    return acct.calendar_id


def calendar_url(calendar_id: str | None) -> str | None:
    return f"https://calendar.google.com/calendar/r?cid={calendar_id}" if calendar_id else None


def _local(day_offset: int, minutes: int) -> str:
    d = settings.semester_start + timedelta(days=day_offset)
    return f"{d:%Y-%m-%d}T{minutes // 60:02d}:{minutes % 60:02d}:00"


def event_body(s: ClassSession) -> dict:
    c = s.course
    until_local = settings.semester_start + timedelta(days=settings.semester_weeks * 7 - 1)
    until_utc = datetime(until_local.year, until_local.month, until_local.day, 23, 59, tzinfo=WIB).astimezone(UTC)
    details = " · ".join(x for x in (c.code, c.klass, c.lecturer) if x)
    return {
        "summary": f"{c.full_name or c.name} ({s.type})",
        "location": s.room,
        "description": "\n".join(x for x in (details, s.note, "Dikelola Trackademia — ubah jam di sini, Trackademia ikut menyesuaikan.") if x),
        "start": {"dateTime": _local(s.day, s.start), "timeZone": TZ_NAME},
        "end": {"dateTime": _local(s.day, s.end), "timeZone": TZ_NAME},
        "recurrence": [f"RRULE:FREQ=WEEKLY;UNTIL={until_utc:%Y%m%dT%H%M%SZ}"],
        "reminders": {"useDefault": False, "overrides": [{"method": "popup", "minutes": s.reminder}] if s.reminder else []},
        "colorId": TONE_COLOR.get(c.tone, "9"),
        "extendedProperties": {"private": {"trackademiaSessionId": s.id}},
    }


def push(g: GoogleClient, acct: GoogleAccount, s: ClassSession) -> None:
    """Create/update (synced) or remove (not synced) the event for one jadwal."""
    cal = ensure_calendar(g, acct)
    if not s.synced:
        remove(g, acct, s)
        return
    body = event_body(s)
    if s.gcal_event_id:
        res = g.request("PUT", f"{API}/calendars/{cal}/events/{s.gcal_event_id}", json=body)
        if res.status_code != 404:
            return
    res = g.request("POST", f"{API}/calendars/{cal}/events", json=body)
    s.gcal_event_id = res.json()["id"]
    g.db.commit()


def remove(g: GoogleClient, acct: GoogleAccount, s: ClassSession) -> None:
    if s.gcal_event_id and acct.calendar_id:
        try:
            g.request("DELETE", f"{API}/calendars/{acct.calendar_id}/events/{s.gcal_event_id}")
        except GoogleError:
            pass  # already gone (410) — nothing left to remove
    s.gcal_event_id = None
    g.db.commit()


def _parse(point: dict) -> datetime | None:
    raw = point.get("dateTime")
    if not raw:
        return None  # all-day event — ignore
    dt = datetime.fromisoformat(raw.replace("Z", "+00:00"))
    return (dt if dt.tzinfo else dt.replace(tzinfo=WIB)).astimezone(WIB)


def pull(g: GoogleClient, db: Session, acct: GoogleAccount) -> dict:
    """Apply time/day/room changes made in Google Calendar; unlink jadwal whose event was deleted there."""
    cal = ensure_calendar(g, acct)
    events: dict[str, dict] = {}
    page: str | None = None
    while True:
        params = {"maxResults": 250, "showDeleted": "true", **({"pageToken": page} if page else {})}
        data = g.request("GET", f"{API}/calendars/{cal}/events", params=params).json()
        for ev in data.get("items", []):
            if ev.get("recurringEventId"):
                continue  # single-occurrence exception — the weekly slot itself didn't move
            sid = ev.get("extendedProperties", {}).get("private", {}).get("trackademiaSessionId")
            if sid:
                events[sid] = ev
        page = data.get("nextPageToken")
        if not page:
            break

    updated = unlinked = skipped = 0
    for s in db.scalars(select(ClassSession).where(ClassSession.user_id == acct.user_id, ClassSession.gcal_event_id.is_not(None))).unique():
        ev = events.get(s.id)
        if ev is None or ev.get("status") == "cancelled":
            s.gcal_event_id, s.synced = None, False
            unlinked += 1
            continue
        start, end = _parse(ev.get("start", {})), _parse(ev.get("end", {}))
        if not start or not end:
            continue
        day = start.weekday()
        new_start, new_end = start.hour * 60 + start.minute, end.hour * 60 + end.minute
        if day > 5 or end.date() != start.date() or new_end <= new_start:
            skipped += 1  # Minggu / lewat tengah malam — tidak didukung jadwal mingguan
            continue
        room = (ev.get("location") or s.room).strip()[:120] or s.room
        if (s.day, s.start, s.end, s.room) != (day, new_start, new_end, room):
            s.day, s.start, s.end, s.room = day, new_start, new_end, room
            updated += 1
    db.commit()
    return {"updated": updated, "unlinked": unlinked, "skipped": skipped}


def sync_all(g: GoogleClient, db: Session, acct: GoogleAccount) -> dict:
    """Pull first (Google wins for moved events), then push every jadwal so both sides match."""
    pulled = pull(g, db, acct)
    pushed = 0
    for s in db.scalars(select(ClassSession).where(ClassSession.user_id == acct.user_id)).unique():
        if s.synced or s.gcal_event_id:
            try:
                push(g, acct, s)
                pushed += int(s.synced)
            except GoogleError:
                pass
    acct.calendar_synced_at = datetime.now(UTC)
    db.commit()
    return {**pulled, "pushed": pushed, "calendarUrl": calendar_url(acct.calendar_id)}
