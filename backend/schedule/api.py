"""/api/sessions — Jadwal Kuliah: CRUD slot mingguan, statistik, deteksi bentrok, ekspor iCalendar."""

import uuid

from django.http import HttpRequest, HttpResponse
from ninja import Router
from ninja.errors import HttpError

from catalog.services import course_by_key, require_class_type
from core.auth import me

from .models import EVENT_TYPE, ClassSession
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
    res = HttpResponse(build_ics(sessions_of(user := me(request)), semester=user.semester_dates), content_type="text/calendar; charset=utf-8")
    res["Content-Disposition"] = 'attachment; filename="jadwal-kuliah-trackademia.ics"'
    return res


def _fields(user, body: SessionIn) -> dict:
    """Model fields for a SessionIn: a class checks its matkul + jenis, a kegiatan gets the fixed jenis."""
    data = body.model_dump(exclude={"subject"})
    if body.subject:
        data["course"] = course_by_key(user, body.subject)
        require_class_type(user, body.type)
        data["title"] = ""
    else:
        data["course"] = None
        data["type"] = EVENT_TYPE
    return data


@router.post("", response={201: SessionOut})
def create_session(request: HttpRequest, body: SessionIn):
    """Tambah jadwal: kuliah (pilih matkul) atau kegiatan lain (`subject` kosong, isi `title` + `tone`)."""
    user = me(request)
    s = ClassSession.objects.create(id=str(uuid.uuid4()), user=user, gcal_pending=True, **_fields(user, body))
    sync_gcal(user, s)
    return 201, to_out(s)


@router.put("/{sid}", response=SessionOut)
def replace_session(request: HttpRequest, sid: str, body: SessionIn):
    user = me(request)
    s = get_session(user, sid)
    for k, v in _fields(user, body).items():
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
    if s.is_event:
        if data.get("subject") or "type" in data:
            raise HttpError(422, "Ubah kegiatan jadi kuliah lewat form Ubah jadwal.")
        data.pop("subject", None)
        if data.get("date"):  # sekali: the date decides the day
            data["day"] = data["date"].weekday()
        elif "day" in data and "date" not in data and s.date:
            raise HttpError(422, "Ubah tanggal kegiatan, bukan harinya.")
        # date: None = jadikan kegiatan berulang tiap minggu (on `day`)
    else:
        if "title" in data or "tone" in data or data.get("date"):
            raise HttpError(422, "Nama, warna & tanggal hanya untuk kegiatan; jadwal kuliah berulang tiap minggu.")
        data.pop("date", None)
        if "subject" in data:
            if not data["subject"]:
                raise HttpError(422, "Ubah kuliah jadi kegiatan lewat form Ubah jadwal.")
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
