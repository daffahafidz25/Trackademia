"""/api/focus/sessions (Focus Timer history) and /api/wrapped (Semester Wrapped)."""

from datetime import UTC, datetime, timedelta
from uuid import UUID

from django.db import IntegrityError, transaction
from django.http import HttpRequest, HttpResponse
from ninja import Router
from ninja.errors import HttpError
from pydantic import Field

from core.auth import me
from core.schemas import Model
from core.timeutil import aware
from tasks.models import Task

from . import wrapped as wrapped_mod
from .models import FocusSession

router = Router(tags=["productivity"])


class FocusIn(Model):
    session_key: UUID
    task_id: str | None = None
    ended_at: datetime
    duration_seconds: int = Field(ge=60, le=10800)


def serialize(s: FocusSession) -> dict:
    return {
        "id": s.session_key,
        "taskId": s.task_id,
        "task": s.task_title,
        "course": s.course_name,
        "at": int(aware(s.ended_at).timestamp() * 1000),
        "min": s.minutes,
    }


@router.get("/focus/sessions")
def list_focus(request: HttpRequest):
    return [serialize(s) for s in FocusSession.objects.filter(user=me(request)).order_by("ended_at")]


@router.delete("/focus/sessions", response={204: None})
def clear_focus(request: HttpRequest):
    """Pengaturan → Akun & data: hapus seluruh riwayat sesi fokus milik user ini."""
    FocusSession.objects.filter(user=me(request)).delete()
    return 204, None


@router.post("/focus/sessions", response={201: dict})
def record_focus(request: HttpRequest, body: FocusIn):
    user = me(request)
    key = str(body.session_key)
    existing = FocusSession.objects.filter(user=user, session_key=key).first()
    if existing:  # the browser retried — same session, count it once
        return 201, serialize(existing)
    task = None
    if body.task_id:
        task = Task.objects.select_related("course").filter(id=body.task_id, user=user).first()
        if task is None:
            raise HttpError(404, "Tugas tidak ditemukan.")
    if body.ended_at.tzinfo is None or body.ended_at > datetime.now(UTC) + timedelta(minutes=5):
        raise HttpError(422, "Waktu selesai sesi tidak valid.")
    try:
        with transaction.atomic():
            session = FocusSession.objects.create(
                user=user,
                session_key=key,
                task=task,
                task_title=task.title if task else None,
                course_name=task.course.name if task and task.course else None,
                ended_at=body.ended_at.astimezone(UTC),
                duration_seconds=body.duration_seconds,
            )
    except IntegrityError:  # the same retry raced us and won
        existing = FocusSession.objects.filter(user=user, session_key=key).first()
        if existing:
            return 201, serialize(existing)
        raise
    return 201, serialize(session)


@router.get("/wrapped/availability", auth=None)
def wrapped_availability(request: HttpRequest, response: HttpResponse):
    response["Cache-Control"] = "no-store"
    now = wrapped_mod.wrapped_now()
    return wrapped_mod.wrapped_semester(now).status(now)


@router.get("/wrapped")
def wrapped(request: HttpRequest, response: HttpResponse):
    response["Cache-Control"] = "private, no-store"
    now = wrapped_mod.wrapped_now()
    semester = wrapped_mod.wrapped_semester(now)
    if not semester.opens <= now < semester.closes:
        return semester.status(now)
    return wrapped_mod.wrapped_report(me(request), semester, now)
