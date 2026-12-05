"""Persist completed focus sessions and calculate semester statistics from user-owned rows."""
from collections import Counter
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta, timezone
from uuid import UUID

from fastapi import APIRouter, HTTPException, Response
from pydantic import Field
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError

from ..deps import DB, CurrentUser
from ..models import Course, FileItem, FocusSession, Task, aware
from ..schemas import Model

router = APIRouter(prefix="/api", tags=["productivity"])
WIB = timezone(timedelta(hours=7))
DAYS = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"]


class FocusIn(Model):
    session_key: UUID
    task_id: str | None = None
    ended_at: datetime
    duration_seconds: int = Field(ge=60, le=10800)


def serialize(s):
    return {"id": s.session_key, "taskId": s.task_id, "task": s.task_title,
            "course": s.course_name, "at": int(aware(s.ended_at).timestamp() * 1000),
            "min": s.duration_seconds / 60}


@router.get("/focus/sessions")
def list_focus(db: DB, user: CurrentUser):
    return [serialize(s) for s in db.scalars(select(FocusSession).where(
        FocusSession.user_id == user.id).order_by(FocusSession.ended_at))]


@router.delete("/focus/sessions", status_code=204)
def clear_focus(db: DB, user: CurrentUser):
    """Pengaturan → Akun & data: hapus seluruh riwayat sesi fokus milik user ini."""
    db.query(FocusSession).filter_by(user_id=user.id).delete()
    db.commit()
    return Response(status_code=204)


@router.post("/focus/sessions", status_code=201)
def record_focus(body: FocusIn, db: DB, user: CurrentUser):
    key = str(body.session_key)
    query = select(FocusSession).where(FocusSession.user_id == user.id, FocusSession.session_key == key)
    existing = db.scalar(query)
    if existing:
        return serialize(existing)
    task = None
    if body.task_id:
        task = db.scalar(select(Task).where(Task.id == body.task_id, Task.user_id == user.id))
        if task is None:
            raise HTTPException(404, "Tugas tidak ditemukan.")
    if body.ended_at.tzinfo is None or body.ended_at > datetime.now(UTC) + timedelta(minutes=5):
        raise HTTPException(422, "Waktu selesai sesi tidak valid.")
    session = FocusSession(user_id=user.id, session_key=key, task_id=task.id if task else None,
                           task_title=task.title if task else None,
                           course_name=task.course.name if task and task.course else None,
                           ended_at=body.ended_at.astimezone(UTC), duration_seconds=body.duration_seconds)
    db.add(session)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        existing = db.scalar(query)
        if existing:
            return serialize(existing)
        raise
    return serialize(session)


def wrapped_now() -> datetime:
    return datetime.now(WIB)


@dataclass(frozen=True)
class WrappedSemester:
    term: str
    start: datetime
    end: datetime         # exclusive WIB boundary for activity
    opens: datetime
    closes: datetime      # exclusive WIB boundary for viewing

    def status(self, now: datetime) -> dict:
        # The preview also becomes a final report while the viewing window is open.
        next_change = next(boundary for boundary in (self.opens, self.end, self.closes) if boundary > now)
        return {
            "term": self.term, "available": self.opens <= now < self.closes,
            "opensAt": self.opens.isoformat(), "closesAt": self.closes.isoformat(),
            "serverTime": now.astimezone(WIB).isoformat(), "changesAt": next_change.isoformat(),
        }


def wrapped_semester(now: datetime) -> WrappedSemester:
    local = now.astimezone(WIB)
    year = local.year
    if 2 <= local.month <= 7:
        return WrappedSemester("Genap", datetime(year, 2, 1, tzinfo=WIB), datetime(year, 7, 1, tzinfo=WIB),
                               datetime(year, 6, 1, tzinfo=WIB), datetime(year, 8, 1, tzinfo=WIB))
    if local.month == 1:
        year -= 1
    return WrappedSemester("Ganjil", datetime(year, 8, 1, tzinfo=WIB), datetime(year + 1, 1, 1, tzinfo=WIB),
                           datetime(year, 12, 1, tzinfo=WIB), datetime(year + 1, 2, 1, tzinfo=WIB))


@router.get("/wrapped/availability")
def wrapped_availability(response: Response):
    response.headers["Cache-Control"] = "no-store"
    now = wrapped_now()
    return wrapped_semester(now).status(now)


@router.get("/wrapped")
def wrapped(db: DB, user: CurrentUser, response: Response):
    response.headers["Cache-Control"] = "private, no-store"
    now = wrapped_now()
    semester = wrapped_semester(now)
    window = semester.status(now)
    if not window["available"]:
        return window

    start, end = semester.start.astimezone(UTC), semester.end.astimezone(UTC)
    completed = db.execute(
        select(Task.done_at, Task.deadline).where(
            Task.user_id == user.id, Task.done_at >= start, Task.done_at < end
        )
    ).all()
    days = Counter()
    hours = Counter()
    on_time = 0
    lead_seconds = 0.0
    for done_at, deadline in completed:
        done = aware(done_at)
        local = done.astimezone(WIB)
        days[local.weekday()] += 1
        hours[local.hour] += 1
        margin = (aware(deadline) - done).total_seconds()
        lead_seconds += margin
        on_time += margin >= 0

    # Workload follows the deadline, including tasks still open and tasks finished in another term.
    task_count = func.count(Task.id)
    ranking = [
        {"key": key, "course": name, "tasks": count}
        for key, name, count in db.execute(
            select(Course.key, Course.name, task_count)
            .join(Task, Task.course_id == Course.id)
            .where(Course.user_id == user.id, Task.user_id == user.id, Task.deadline >= start, Task.deadline < end)
            .group_by(Course.id, Course.key, Course.name)
            .order_by(task_count.desc(), func.lower(Course.name), Course.key)
        )
    ]
    file_counts = dict(db.execute(
        select(FileItem.source_kind, func.count(FileItem.id))
        .where(FileItem.user_id == user.id, FileItem.created_at >= start, FileItem.created_at < end)
        .group_by(FileItem.source_kind)
    ).all())
    seconds = func.sum(FocusSession.duration_seconds)
    focus_course = func.coalesce(FocusSession.course_name, "Fokus bebas")
    focus = db.execute(
        select(focus_course, seconds, func.count(FocusSession.id))
        .where(FocusSession.user_id == user.id, FocusSession.ended_at >= start, FocusSession.ended_at < end)
        .group_by(focus_course)
        .order_by(seconds.desc(), focus_course)
    ).all()

    count = len(completed)
    rate = round(on_time / count * 100, 1) if count else None
    avg_minutes = lead_seconds / count / 60 if count else None
    total_minutes = sum(row[1] for row in focus) / 60
    if not count and not total_minutes:
        persona = "The Fresh Starter"
    elif rate is not None and rate >= 90:
        persona = "The Deadline Slayer"
    elif total_minutes >= 600:
        persona = "The Deep Focus Master"
    else:
        persona = "The Consistent Learner"

    # In a tie, keep the earliest weekday/hour as the headline. The chart retains every count.
    peak_day = max(range(7), key=lambda day: days[day])
    peak_hour = max(range(24), key=lambda hour: hours[hour])
    return {
        **window,
        "start": semester.start.date().isoformat(), "end": semester.end.date().isoformat(),
        "ended": now >= end, "completed": count,
        "topCourse": ranking[0]["course"] if ranking else None, "courseRanking": ranking,
        "onTimeCount": on_time, "onTimeRate": rate, "averageLeadMinutes": avg_minutes,
        "averageLeadHours": round(avg_minutes / 60, 1) if count else None,
        "productiveDay": DAYS[peak_day] if count else None,
        "weekdayCounts": [days[day] for day in range(7)],
        "peakHour": peak_hour if count else None, "peakHourCount": hours[peak_hour],
        "files": sum(file_counts.values()), "taskFiles": file_counts.get("tugas", 0),
        "focusMinutes": total_minutes, "focusSessions": sum(row[2] for row in focus),
        "focusByCourse": [{"course": name, "minutes": duration / 60} for name, duration, _ in focus],
        "persona": persona,
    }
