"""Google Calendar: weekly recurring events in a dedicated "Trackademia — Jadwal Kuliah" calendar, two-way.

Push: every jadwal with `synced=True` becomes one recurring event (RRULE weekly until the end of the semester,
popup reminder = the jadwal's reminder). Pull: if the user drags the event to another time/day or edits the
location in Google Calendar, the jadwal in Trackademia follows. Scope: calendar.app.created (own calendar only).
"""

from datetime import UTC, datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import settings
from ..models import ClassSession, GoogleAccount, Task, aware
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
    res = g.request("POST", f"{API}/calendars", json={"summary": CALENDAR_NAME, "timeZone": TZ_NAME, "description": "Jadwal kuliah dan deadline yang dikelola Trackademia."})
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
            s.gcal_pending = False
            g.db.commit()
            return
    res = g.request("POST", f"{API}/calendars/{cal}/events", json=body)
    s.gcal_event_id = res.json()["id"]
    s.gcal_pending = False
    g.db.commit()


def remove(g: GoogleClient, acct: GoogleAccount, s: ClassSession) -> None:
    if s.gcal_event_id and acct.calendar_id:
        try:
            g.request("DELETE", f"{API}/calendars/{acct.calendar_id}/events/{s.gcal_event_id}")
        except GoogleError:
            pass  # already gone (410) — nothing left to remove
    s.gcal_event_id = None
    s.gcal_pending = False
    g.db.commit()


def task_body(t: Task) -> dict:
    # A 15-minute slot ending exactly at the deadline. Pull the event end as the deadline.
    end = aware(t.deadline)
    start = end - timedelta(minutes=15)
    return {
        "summary": f"Deadline: {t.title}",
        "description": "Deadline Trackademia berada pada akhir acara ini.",
        "start": {"dateTime": start.isoformat(), "timeZone": TZ_NAME},
        "end": {"dateTime": end.isoformat(), "timeZone": TZ_NAME},
        "extendedProperties": {"private": {"trackademiaTaskId": t.id}},
        "reminders": {"useDefault": False, "overrides": [{"method": "popup", "minutes": 15}] if t.reminder else []},
    }


def push_task(g: GoogleClient, acct: GoogleAccount, t: Task) -> None:
    cal = ensure_calendar(g, acct)
    body = task_body(t)
    res = None
    if t.gcal_event_id:
        res = g.request("PUT", f"{API}/calendars/{cal}/events/{t.gcal_event_id}", json=body)
    if res is None or res.status_code == 404:
        res = g.request("POST", f"{API}/calendars/{cal}/events", json=body)
        t.gcal_event_id = res.json()["id"]
    t.gcal_pending = False
    g.db.commit()


def remove_task(g: GoogleClient, acct: GoogleAccount, t: Task) -> None:
    if t.gcal_event_id and acct.calendar_id:
        g.request("DELETE", f"{API}/calendars/{acct.calendar_id}/events/{t.gcal_event_id}")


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
    task_events: dict[str, dict] = {}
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
            tid = ev.get("extendedProperties", {}).get("private", {}).get("trackademiaTaskId")
            if tid:
                task_events[tid] = ev
        page = data.get("nextPageToken")
        if not page:
            break

    updated = unlinked = skipped = 0
    for s in db.scalars(select(ClassSession).where(ClassSession.user_id == acct.user_id, ClassSession.gcal_event_id.is_not(None))).unique():
        if s.gcal_pending:
            continue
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
    task_updated = 0
    for t in db.scalars(select(Task).where(Task.user_id == acct.user_id)).unique():
        if t.gcal_pending:
            continue  # local edit failed to push; do not overwrite it with stale Google data
        ev = task_events.get(t.id)
        if ev is None or ev.get("status") == "cancelled" or not t.gcal_event_id:
            continue  # external deletion never deletes an academic task
        end = _parse(ev.get("end", {}))
        if end and aware(t.deadline) != end:
            t.deadline = end.astimezone(UTC)
            task_updated += 1
    db.commit()
    return {"updated": updated, "unlinked": unlinked, "skipped": skipped, "taskUpdated": task_updated}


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
    task_pushed = 0
    for t in db.scalars(select(Task).where(Task.user_id == acct.user_id)).unique():
        try:
            push_task(g, acct, t)
            task_pushed += 1
        except GoogleError:
            pass
    acct.calendar_synced_at = datetime.now(UTC)
    db.commit()
    return {**pulled, "pushed": pushed, "taskPushed": task_pushed, "calendarUrl": calendar_url(acct.calendar_id)}
