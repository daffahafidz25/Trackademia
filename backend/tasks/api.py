"""/api/tasks, /api/settings/reminders, /api/notifications, /api/dashboard."""

import uuid
from datetime import UTC, datetime

from django.db import transaction
from django.http import HttpRequest, HttpResponse
from ninja import File, Router, UploadedFile
from ninja.errors import HttpError

from catalog.models import DocType
from core.auth import me
from core.timeutil import WIB, aware
from myfile.models import FileItem
from myfile.services import MAX_FILES, remove_file, store_uploads

from .models import Notification, Task
from .schemas import DashboardOut, NotificationIn, NotificationOut, ReminderIO, TaskIn, TaskOut
from .services import (
    ATTACH_TYPE,
    all_done,
    apply,
    export_csv,
    generate_reminders,
    get_task,
    notify,
    offsets_of,
    reload,
    settings_of,
    summarize,
    sync_task,
    tasks_of,
    to_out,
)

router = Router(tags=["tugas"], by_alias=True)


def _out(t: Task) -> TaskOut:
    return to_out(reload(t), offsets_of(t.user))


# ───────────────────────────── tasks ─────────────────────────────
@router.get("/tasks/export.csv")
def export_tasks_csv(request: HttpRequest):
    """Ekspor tugas (.csv) — semua tugas + progresnya."""
    now = datetime.now(UTC)
    res = HttpResponse(export_csv(list(tasks_of(me(request))), now), content_type="text/csv; charset=utf-8")
    res["Content-Disposition"] = f'attachment; filename="trackademia-tugas-{now.astimezone(WIB):%Y-%m-%d}.csv"'
    return res


@router.get("/tasks", response=list[TaskOut])
def list_tasks(request: HttpRequest):
    user = me(request)
    offs = offsets_of(user)
    return [to_out(t, offs) for t in tasks_of(user)]


@router.post("/tasks", response={201: TaskOut})
def create_task(request: HttpRequest, body: TaskIn):
    user = me(request)
    with transaction.atomic():
        t = Task(id=str(uuid.uuid4()), user=user, title=body.title, deadline=body.deadline, gcal_pending=True)
        if all_done(body):
            t.done_at = datetime.now(UTC)
        apply(user, t, body)
        notify(user, "added", f"Tugas “{t.title}” ditambahkan." + (" Pengingat dijadwalkan." if t.reminder else ""))
    sync_task(user, t)
    return 201, _out(t)


@router.put("/tasks/{tid}", response=TaskOut)
def update_task(request: HttpRequest, tid: str, body: TaskIn):
    user = me(request)
    t = get_task(user, tid)
    with transaction.atomic():
        was_done = t.done_at is not None
        apply(user, t, body)
        if all_done(body) and not was_done:
            t.done_at = datetime.now(UTC)
            notify(user, "done", f"{t.title} selesai. Kerja bagus!")
        elif not all_done(body):
            t.done_at = None
        t.gcal_pending = True
        t.save(update_fields=["done_at", "gcal_pending"])
        t.attachments.update(source_task=t.title)  # keep the "dari tugas" label in My File in sync with the title
    sync_task(user, t)
    return _out(t)


@router.delete("/tasks/{tid}", response={204: None})
def delete_task(request: HttpRequest, tid: str):
    """Lampiran tetap ada di My File (hanya tautannya ke tugas yang dilepas)."""
    user = me(request)
    t = get_task(user, tid)
    sync_task(user, t, delete=True)
    t.delete()
    return 204, None


@router.post("/tasks/{tid}/files", response={201: TaskOut})
def attach_files(request: HttpRequest, tid: str, files: File[list[UploadedFile]]):
    """Lampiran tugas → otomatis tersimpan di My File (matkul tugas, tipe "Tugas") dan Google Drive."""
    user = me(request)
    t = get_task(user, tid)
    if t.course is None:
        raise HttpError(400, "Pilih mata kuliah tugas dulu supaya lampiran masuk ke folder yang tepat.")
    if not files or len(files) > MAX_FILES:
        raise HttpError(400, f"Lampirkan 1–{MAX_FILES} file.")
    name, tone = ATTACH_TYPE
    DocType.objects.get_or_create(user=user, name=name, defaults={"tone": tone, "position": 99})
    created = store_uploads(user, t.course, name, files, task=t)
    notify(user, "attach", f"{len(created)} file dilampirkan ke {t.title} — otomatis masuk My File.")
    return 201, _out(t)


@router.delete("/tasks/{tid}/files/{fid}", response=TaskOut)
def remove_attachment(request: HttpRequest, tid: str, fid: str):
    """Hapus lampiran: file ikut terhapus dari My File (dan masuk Sampah Google Drive)."""
    user = me(request)
    t = get_task(user, tid)
    f = FileItem.objects.filter(id=fid, user=user, task=t).first()
    if f is None:
        raise HttpError(404, "Lampiran tidak ditemukan.")
    remove_file(user, f)
    return _out(t)


# ───────────────────────────── reminders ─────────────────────────────
def _reminder_io(user) -> ReminderIO:
    rs = settings_of(user)
    return ReminderIO(offsets=rs.offset_hours, daily_time=rs.daily_time, in_app=rs.in_app, browser=rs.browser)


@router.get("/settings/reminders", response=ReminderIO)
def get_reminders(request: HttpRequest):
    return _reminder_io(me(request))


@router.put("/settings/reminders", response=ReminderIO)
def save_reminders(request: HttpRequest, body: ReminderIO):
    user = me(request)
    rs = settings_of(user)
    rs.offsets = ",".join(str(h) for h in sorted(set(body.offsets), reverse=True))
    rs.daily_time, rs.in_app, rs.browser = body.daily_time, body.in_app, body.browser
    rs.save()
    return _reminder_io(user)


# ───────────────────────────── notifications ─────────────────────────────
def _notif_out(n: Notification) -> NotificationOut:
    return NotificationOut(id=n.id, kind=n.kind, message=n.message, read=n.read, created_at=aware(n.created_at))


@router.get("/notifications", response=list[NotificationOut])
def list_notifications(request: HttpRequest):
    """50 notifikasi terbaru; pengingat & keterlambatan yang jatuh tempo dibuat saat ini juga."""
    user = me(request)
    generate_reminders(user)
    return [_notif_out(n) for n in Notification.objects.filter(user=user).order_by("-created_at", "-id")[:50]]


@router.post("/notifications", response={201: NotificationOut})
def add_notification(request: HttpRequest, body: NotificationIn):
    return 201, _notif_out(Notification.objects.create(user=me(request), kind=body.kind, message=body.message))


@router.post("/notifications/read-all", response={204: None})
def read_all(request: HttpRequest):
    Notification.objects.filter(user=me(request), read=False).update(read=True)
    return 204, None


def _notif(request: HttpRequest, nid: int) -> Notification:
    n = Notification.objects.filter(id=nid, user=me(request)).first()
    if n is None:
        raise HttpError(404, "Notifikasi tidak ditemukan.")
    return n


@router.post("/notifications/{nid}/read", response={204: None})
def read_one(request: HttpRequest, nid: int):
    n = _notif(request, nid)
    n.read = True
    n.save(update_fields=["read"])
    return 204, None


@router.delete("/notifications/{nid}", response={204: None})
def delete_notification(request: HttpRequest, nid: int):
    _notif(request, nid).delete()
    return 204, None


# ───────────────────────────── dashboard ─────────────────────────────
@router.get("/dashboard", response=DashboardOut)
def dashboard(request: HttpRequest):
    """Ringkasan Dashboard: angka-angka statistik tugas dihitung di server."""
    return summarize(list(tasks_of(me(request))), datetime.now(UTC))
