"""Ringkasan Dashboard: angka-angka statistik tugas dihitung di server (satu sumber kebenaran untuk web & tes)."""
from collections import Counter
from datetime import UTC, datetime, timedelta

from fastapi import APIRouter
from sqlalchemy import select

from ..deps import DB, CurrentUser
from ..models import Task, aware
from ..schemas import Model

router = APIRouter(prefix="/api", tags=["dashboard"])

SOON = timedelta(days=7)


class CourseLoad(Model):
    #: course key (front-end looks up name & colour in the shared catalogue)
    key: str
    open: int


class DashboardOut(Model):
    total: int
    open: int
    late: int
    #: open, not late, deadline within the next 7 days
    soon: int
    done: int
    #: finished during the last 7 days
    done_week: int
    #: share of all tasks that are done, 0–100
    done_ratio: int
    #: open tasks per course, busiest first
    per_course: list[CourseLoad]
    #: open tasks without a course
    no_course: int


def summarize(tasks: list[Task], now: datetime) -> DashboardOut:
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


@router.get("/dashboard", response_model=DashboardOut)
def dashboard(db: DB, user: CurrentUser):
    tasks = list(db.scalars(select(Task).where(Task.user_id == user.id)).unique())
    return summarize(tasks, datetime.now(UTC))
