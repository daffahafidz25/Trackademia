"""Google Calendar: weekly recurring events in a dedicated "Trackademia — Jadwal Kuliah" calendar, two-way.

Push: every jadwal with `synced=True` becomes one recurring event (RRULE weekly until the end of the semester,
popup reminder = the jadwal's reminder); every tugas becomes a 15-minute "Deadline: …" event. Pull: if the user drags
an event to another time/day or edits the location in Google Calendar, Trackademia follows.
Scope: calendar.app.created (only the calendar Trackademia made).
"""

from datetime import UTC, date, datetime, timedelta

from django.utils import timezone

from core.academic import first_weekday, semester_range
from core.timeutil import WIB, aware
from schedule.models import ClassSession
from tasks.models import Task

from ..models import GoogleAccount
from .client import GoogleClient, GoogleError

API = "https://www.googleapis.com/calendar/v3"
CALENDAR_NAME = "Trackademia — Jadwal Kuliah"
TZ_NAME = "Asia/Jakarta"
#: palette tone → closest Google Calendar event colorId
TONE_COLOR = {"cobalt": "9", "indigo": "1", "violet": "3", "sky": "7", "teal": "2", "emerald": "10", "amber": "5", "rose": "11"}


def ensure_calendar(g: GoogleClient, acct: GoogleAccount) -> str:
    if acct.calendar_id:
        res = g.request("GET", f"{API}/calendars/{acct.calendar_id}")
        if res.status_code == 200:
            return acct.calendar_id
    res = g.request("POST", f"{API}/calendars", json={"summary": CALENDAR_NAME, "timeZone": TZ_NAME, "description": "Jadwal kuliah dan deadline yang dikelola Trackademia."})
    acct.calendar_id = res.json()["id"]
    acct.save(update_fields=["calendar_id"])
    return acct.calendar_id


def calendar_url(calendar_id: str | None) -> str | None:
    return f"https://calendar.google.com/calendar/r?cid={calendar_id}" if calendar_id else None


def _local(start: date, weekday: int, minutes: int) -> str:
    d = first_weekday(start, weekday)
    return f"{d:%Y-%m-%d}T{minutes // 60:02d}:{minutes % 60:02d}:00"


def semester_until_utc(last: date | None = None) -> datetime:
    """23.59 WIB on the last day of the masa perkuliahan, in UTC (RRULE UNTIL)."""
    last = last or semester_range()[1]
    return datetime(last.year, last.month, last.day, 23, 59, tzinfo=WIB).astimezone(UTC)


def event_body(s: ClassSession) -> dict:
    c = s.course
    first, last = s.user.semester_dates
    if s.date:
        first = s.date  # first_weekday(date, its own weekday) == date
    details = " · ".join(x for x in (c.code, c.klass, c.lecturer) if x) if c else ""
    return {
        "summary": s.summary,
        "location": s.room,
        "description": "\n".join(x for x in (details, s.note, "Dikelola Trackademia — ubah jam di sini, Trackademia ikut menyesuaikan.") if x),
        "start": {"dateTime": _local(first, s.day, s.start), "timeZone": TZ_NAME},
        "end": {"dateTime": _local(first, s.day, s.end), "timeZone": TZ_NAME},
        # kuliah repeats weekly over the masa perkuliahan; a kegiatan is a single event on its date
        "recurrence": [] if s.date else [f"RRULE:FREQ=WEEKLY;UNTIL={semester_until_utc(last):%Y%m%dT%H%M%SZ}"],
        "reminders": {"useDefault": False, "overrides": [{"method": "popup", "minutes": s.reminder}] if s.reminder else []},
        "colorId": TONE_COLOR.get(s.color, "9"),
        "extendedProperties": {"private": {"trackademiaSessionId": s.id}},
    }


def _mark_sent(obj, event_id: str | None) -> None:
    obj.gcal_event_id, obj.gcal_pending = event_id, False
    obj.save(update_fields=["gcal_event_id", "gcal_pending"])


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
            _mark_sent(s, s.gcal_event_id)
            return
    res = g.request("POST", f"{API}/calendars/{cal}/events", json=body)
    _mark_sent(s, res.json()["id"])


def remove(g: GoogleClient, acct: GoogleAccount, s: ClassSession) -> None:
    if s.gcal_event_id and acct.calendar_id:
        try:
            g.request("DELETE", f"{API}/calendars/{acct.calendar_id}/events/{s.gcal_event_id}")
        except GoogleError:
            pass  # already gone (410) — nothing left to remove
    if s.pk and ClassSession.objects.filter(pk=s.pk).exists():
        _mark_sent(s, None)
    else:
        s.gcal_event_id, s.gcal_pending = None, False


def task_body(t: Task) -> dict:
    # A 15-minute slot ending exactly at the deadline. Pull reads the event end as the deadline.
    end = aware(t.deadline)
    start = end - timedelta(minutes=15)
    return {
        "summary": f"Deadline: {t.title}",
        "description": (f"{t.description}\n\n" if t.description else "") + "Deadline Trackademia berada pada akhir acara ini.",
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
    event_id = t.gcal_event_id
    if res is None or res.status_code == 404:
        event_id = g.request("POST", f"{API}/calendars/{cal}/events", json=body).json()["id"]
    _mark_sent(t, event_id)


def remove_task(g: GoogleClient, acct: GoogleAccount, t: Task) -> None:
    if t.gcal_event_id and acct.calendar_id:
        g.request("DELETE", f"{API}/calendars/{acct.calendar_id}/events/{t.gcal_event_id}")


def _parse(point: dict) -> datetime | None:
    raw = point.get("dateTime")
    if not raw:
        return None  # all-day event — ignore
    dt = datetime.fromisoformat(raw.replace("Z", "+00:00"))
    return (dt if dt.tzinfo else dt.replace(tzinfo=WIB)).astimezone(WIB)


def _remote_events(g: GoogleClient, cal: str) -> tuple[dict[str, dict], dict[str, dict]]:
    """All Trackademia events in the calendar (jadwal by session id, deadlines by task id), every page."""
    sessions: dict[str, dict] = {}
    tasks: dict[str, dict] = {}
    page: str | None = None
    while True:
        params = {"maxResults": 250, "showDeleted": "true", **({"pageToken": page} if page else {})}
        data = g.request("GET", f"{API}/calendars/{cal}/events", params=params).json()
        for ev in data.get("items", []):
            if ev.get("recurringEventId"):
                continue  # single-occurrence exception — the weekly slot itself didn't move
            private = ev.get("extendedProperties", {}).get("private", {})
            if sid := private.get("trackademiaSessionId"):
                sessions[sid] = ev
            if tid := private.get("trackademiaTaskId"):
                tasks[tid] = ev
        page = data.get("nextPageToken")
        if not page:
            return sessions, tasks


def pull(g: GoogleClient, acct: GoogleAccount) -> dict:
    """Apply time/day/room changes made in Google Calendar; unlink jadwal whose event was deleted there."""
    events, task_events = _remote_events(g, ensure_calendar(g, acct))

    updated = unlinked = skipped = 0
    for s in ClassSession.objects.filter(user_id=acct.user_id, gcal_event_id__isnull=False):
        if s.gcal_pending:
            continue  # a local edit is waiting to be pushed — don't overwrite it with stale Google data
        ev = events.get(s.id)
        if ev is None or ev.get("status") == "cancelled":
            s.gcal_event_id, s.synced = None, False
            s.save(update_fields=["gcal_event_id", "synced"])
            unlinked += 1
            continue
        start, end = _parse(ev.get("start", {})), _parse(ev.get("end", {}))
        if not start or not end:
            continue
        day = start.weekday()
        new_start, new_end = start.hour * 60 + start.minute, end.hour * 60 + end.minute
        if end.date() != start.date() or new_end <= new_start:
            skipped += 1  # lewat tengah malam — tidak didukung jadwal mingguan
            continue
        room = (ev.get("location") or s.room).strip()[:120] or s.room
        new_date = start.date() if s.date else None  # a one-off kegiatan moved to another day in Google moves its date
        if (s.day, s.start, s.end, s.room, s.date) != (day, new_start, new_end, room, new_date):
            s.day, s.start, s.end, s.room, s.date = day, new_start, new_end, room, new_date
            s.save(update_fields=["day", "start", "end", "room", "date"])
            updated += 1

    task_updated = 0
    for t in Task.objects.filter(user_id=acct.user_id):
        if t.gcal_pending:
            continue
        ev = task_events.get(t.id)
        if ev is None or ev.get("status") == "cancelled" or not t.gcal_event_id:
            continue  # external deletion never deletes an academic task
        end = _parse(ev.get("end", {}))
        if end and aware(t.deadline) != end:
            t.deadline = end.astimezone(UTC)
            t.save(update_fields=["deadline"])
            task_updated += 1
    return {"updated": updated, "unlinked": unlinked, "skipped": skipped, "taskUpdated": task_updated}


def sync_all(g: GoogleClient, acct: GoogleAccount) -> dict:
    """Pull first (Google wins for moved events), then push every jadwal and tugas so both sides match."""
    pulled = pull(g, acct)
    pushed = 0
    for s in ClassSession.objects.select_related("course").filter(user_id=acct.user_id):
        if s.synced or s.gcal_event_id:
            try:
                push(g, acct, s)
                pushed += int(s.synced)
            except GoogleError:
                pass
    task_pushed = 0
    for t in Task.objects.filter(user_id=acct.user_id):
        try:
            push_task(g, acct, t)
            task_pushed += 1
        except GoogleError:
            pass
    acct.calendar_synced_at = timezone.now()
    acct.save(update_fields=["calendar_synced_at"])
    return {**pulled, "pushed": pushed, "taskPushed": task_pushed, "calendarUrl": calendar_url(acct.calendar_id)}
