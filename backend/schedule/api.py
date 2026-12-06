"""/api/sessions — Jadwal Kuliah: CRUD slot mingguan, statistik, deteksi bentrok, ekspor iCalendar."""

import uuid

from django.http import HttpRequest, HttpResponse
from ninja import Router
from ninja.errors import HttpError

from catalog.services import course_by_key, require_class_type
from core.auth import me

from .models import ClassSession
from .schemas import Conflict, ScheduleStats, SessionIn, SessionOut, SessionPatch
from .services import build_ics, clash_pairs, get_session, schedule_stats, sessions_of, sync_gcal, to_out

router = Router(tags=["jadwal kuliah"], by_alias=True)


@router.get("", response=list[SessionOut])
def list_sessions(request: HttpRequest):
    return [to_out(s) for s in sessions_of(me(request))]


@router.get("/stats", response=ScheduleStats, url_name="schedule_stats")
def stats(request: HttpRequest):
    """Statistik jadwal (SKS, jam per minggu, hari tersibuk, sinkron GCal, bentrok)."""
    return schedule_stats(sessions_of(me(request)))


@router.get("/conflicts", response=list[Conflict])
def conflicts(request: HttpRequest):
    """Jadwal yang bentrok."""
    return [Conflict(a=a.id, b=b.id) for a, b in clash_pairs(sessions_of(me(request)))]


@router.get("/export.ics")
def export_ics(request: HttpRequest):
    """Ekspor jadwal (.ics)."""
    res = HttpResponse(build_ics(sessions_of(me(request))), content_type="text/calendar; charset=utf-8")
    res["Content-Disposition"] = 'attachment; filename="jadwal-kuliah-trackademia.ics"'
    return res


@router.post("", response={201: SessionOut})
def create_session(request: HttpRequest, body: SessionIn):
    user = me(request)
    course = course_by_key(user, body.subject)
    require_class_type(user, body.type)
    s = ClassSession.objects.create(id=str(uuid.uuid4()), user=user, course=course, gcal_pending=True, **body.model_dump(exclude={"subject"}))
    sync_gcal(user, s)
    return 201, to_out(s)


@router.put("/{sid}", response=SessionOut)
def replace_session(request: HttpRequest, sid: str, body: SessionIn):
    user = me(request)
    s = get_session(user, sid)
    s.course = course_by_key(user, body.subject)
    require_class_type(user, body.type)
    for k, v in body.model_dump(exclude={"subject"}).items():
        setattr(s, k, v)
    s.gcal_pending = True
    s.save()
    sync_gcal(user, s)
    return to_out(s)


@router.patch("/{sid}", response=SessionOut)
def update_session(request: HttpRequest, sid: str, body: SessionPatch):
    user = me(request)
    s = get_session(user, sid)
    data = body.model_dump(exclude_unset=True)
    if "subject" in data:
        s.course = course_by_key(user, data.pop("subject"))
    if "type" in data:
        require_class_type(user, data["type"])
    if data.get("end", s.end) <= data.get("start", s.start):
        raise HttpError(422, "Jam selesai harus setelah jam mulai.")
    for k, v in data.items():
        setattr(s, k, v)
    s.gcal_pending = True
    s.save()
    sync_gcal(user, s)
    return to_out(s)


@router.delete("/{sid}", response={204: None})
def delete_session(request: HttpRequest, sid: str):
    user = me(request)
    s = get_session(user, sid)
    sync_gcal(user, s, delete=True)
    s.delete()
    return 204, None
