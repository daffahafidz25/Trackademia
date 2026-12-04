"""Persist completed focus sessions and calculate semester statistics from user-owned rows."""
from collections import Counter
from datetime import UTC, datetime, timedelta, timezone
from uuid import UUID

from fastapi import APIRouter, HTTPException
from pydantic import Field
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from ..config import settings
from ..deps import DB, CurrentUser
from ..models import FileItem, FocusSession, Task, aware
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


@router.get("/wrapped")
def wrapped(db: DB, user: CurrentUser):
    start = datetime.combine(settings.semester_start, datetime.min.time(), WIB).astimezone(UTC)
    end = start + timedelta(weeks=settings.semester_weeks)
    def within(dt):
        return dt is not None and start <= aware(dt) < end
    tasks = db.scalars(select(Task).where(Task.user_id == user.id)).unique().all()
    completed = [t for t in tasks if within(t.done_at)]
    due = [t for t in tasks if within(t.deadline)]
    courses = Counter(t.course.name for t in due if t.course)
    days = Counter(aware(t.done_at).astimezone(WIB).weekday() for t in completed)
    on_time = sum(aware(t.done_at) <= aware(t.deadline) for t in completed)
    avg = sum((aware(t.deadline) - aware(t.done_at)).total_seconds() for t in completed) / len(completed) / 3600 if completed else None
    files = db.scalars(select(FileItem).where(FileItem.user_id == user.id)).all()
    focus = db.scalars(select(FocusSession).where(FocusSession.user_id == user.id)).all()
    minutes = Counter()
    for s in focus:
        if within(s.ended_at):
            minutes[s.course_name or "Fokus bebas"] += s.duration_seconds / 60
    rate = round(on_time / len(completed) * 100, 1) if completed else None
    total = sum(minutes.values())
    persona = "The Fresh Starter" if not completed and not total else "The Deadline Slayer" if rate is not None and rate >= 90 else "The Deep Focus Master" if total >= 600 else "The Consistent Learner"
    return {"start": settings.semester_start.isoformat(), "end": end.astimezone(WIB).date().isoformat(),
            "ended": datetime.now(UTC) >= end, "completed": len(completed),
            "topCourse": courses.most_common(1)[0][0] if courses else None,
            "onTimeRate": rate, "averageLeadHours": round(avg, 1) if avg is not None else None,
            "productiveDay": DAYS[days.most_common(1)[0][0]] if days else None,
            "files": sum(within(f.created_at) for f in files), "focusMinutes": total,
            "focusByCourse": [{"course": c, "minutes": m} for c, m in minutes.most_common()], "persona": persona}
