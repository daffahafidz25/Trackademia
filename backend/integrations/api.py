"""/api/google — hubungkan / putuskan Google, status koneksi, dan sinkron manual Drive & Calendar."""

from typing import Literal
from urllib.parse import urlencode

from django.conf import settings
from django.core import signing
from django.db import transaction
from django.db.models import Sum
from django.http import HttpRequest, HttpResponseRedirect
from ninja import Router
from ninja.errors import HttpError
from pydantic import BaseModel

from accounts.cas import safe_next
from core.auth import me
from core.timeutil import aware
from myfile.models import FileItem
from schedule.models import ClassSession
from tasks.models import Task

from .google import account_of, calendar, client_for, drive
from .google.client import GoogleClient, GoogleError, authorization_url, configured, exchange_code, has_scope, revoke, save_tokens
from .models import DriveFolder

router = Router(tags=["google"])
STATE_SALT = "trackademia-google-oauth"


class ServiceStatus(BaseModel):
    connected: bool
    url: str | None = None
    lastSync: str | None = None


class GoogleStatus(BaseModel):
    configured: bool
    email: str | None = None
    drive: ServiceStatus
    calendar: ServiceStatus


class DriveSummary(BaseModel):
    """Sidebar widget: what Trackademia keeps in the student's Drive (not the account's whole quota)."""

    connected: bool
    #: files copied into Academic Tracker / their total size
    files: int = 0
    sizeKb: int = 0
    #: files not (yet) copied — failed, or uploaded before Drive was connected
    pending: int = 0
    lastSync: str | None = None
    #: the Google account is (almost) out of space, so new copies may fail
    nearFull: bool = False
    freeMb: int | None = None


def _scope(service: str) -> str:
    return settings.GOOGLE_DRIVE_SCOPE if service == "drive" else settings.GOOGLE_CALENDAR_SCOPE


def _require_configured() -> None:
    if not configured():
        raise HttpError(503, "Integrasi Google belum dikonfigurasi di server (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET).")


def _fail(e: GoogleError):
    raise HttpError(e.status if e.status in (400, 401) else 502, e.message)


def _iso(dt) -> str | None:
    return aware(dt).isoformat() if dt else None


@router.get("/status", response=GoogleStatus)
def status(request: HttpRequest):
    user = me(request)
    acct = account_of(user) if configured() else None
    root = DriveFolder.objects.filter(user=user, key="root").first()
    return GoogleStatus(
        configured=configured(),
        email=acct.email if acct else None,
        drive=ServiceStatus(
            connected=has_scope(acct, settings.GOOGLE_DRIVE_SCOPE),
            url=drive.folder_url(root.folder_id) if root else None,
            lastSync=_iso(acct.drive_synced_at) if acct else None,
        ),
        calendar=ServiceStatus(
            connected=has_scope(acct, settings.GOOGLE_CALENDAR_SCOPE),
            url=calendar.calendar_url(acct.calendar_id) if acct else None,
            lastSync=_iso(acct.calendar_synced_at) if acct else None,
        ),
    )


@router.get("/drive/summary", response=DriveSummary)
def drive_summary(request: HttpRequest):
    """Ringkasan Drive untuk sidebar: isi folder Academic Tracker + peringatan kalau penyimpanan Google hampir penuh."""
    user = me(request)
    if not configured():
        return DriveSummary(connected=False)
    with client_for(user, settings.GOOGLE_DRIVE_SCOPE) as g:
        if g is None:
            return DriveSummary(connected=False)
        mine = FileItem.objects.filter(user=user)
        synced = mine.filter(drive_status="synced")
        summary = DriveSummary(
            connected=True,
            files=synced.count(),
            sizeKb=synced.aggregate(s=Sum("size_kb"))["s"] or 0,
            pending=mine.exclude(drive_status="synced").count(),
            lastSync=_iso(g.acct.drive_synced_at),
        )
        try:
            summary.nearFull, summary.freeMb = drive.near_full(g)
        except GoogleError:
            pass  # the quota is only a courtesy warning
        return summary


@router.get("/connect")
def connect(request: HttpRequest, service: Literal["drive", "calendar", "all"] = "all", next: str | None = None):
    """Arahkan browser ke layar izin Google. Dibuka sebagai navigasi biasa (bukan fetch)."""
    _require_configured()
    scopes = [settings.GOOGLE_DRIVE_SCOPE, settings.GOOGLE_CALENDAR_SCOPE] if service == "all" else [_scope(service)]
    dest = safe_next(next, "/jadwal" if service == "calendar" else "/my-file")
    state = signing.dumps({"uid": me(request).id, "next": dest, "service": service}, salt=STATE_SALT)
    return HttpResponseRedirect(authorization_url(scopes, state))


@router.get("/callback", auth=None)
def callback(request: HttpRequest, state: str = "", code: str | None = None, error: str | None = None):
    """Google mengembalikan user ke sini. Tukar code → token, simpan, lalu siapkan folder/kalender."""
    try:
        data = signing.loads(state, salt=STATE_SALT, max_age=600)
    except signing.BadSignature:
        return HttpResponseRedirect(f"{settings.FRONTEND_URL}/my-file?{urlencode({'google': 'gagal'})}")
    dest, service = data["next"], data["service"]

    def back(result: str) -> HttpResponseRedirect:
        return HttpResponseRedirect(f"{settings.FRONTEND_URL}{dest}?{urlencode({'google': result, 'layanan': service})}")

    if error or not code:
        return back("batal")
    try:
        acct = save_tokens(data["uid"], exchange_code(code))
        with GoogleClient(acct) as g:
            # bootstrap so the user immediately sees the folder / calendar in Google
            if has_scope(acct, settings.GOOGLE_DRIVE_SCOPE) and service in ("drive", "all"):
                drive.sync_all(g, acct)
            if has_scope(acct, settings.GOOGLE_CALENDAR_SCOPE) and service in ("calendar", "all"):
                calendar.sync_all(g, acct)
    except GoogleError:
        return back("gagal")
    return back("terhubung")


@router.post("/disconnect", response={204: None})
@transaction.atomic
def disconnect(request: HttpRequest):
    """Cabut izin & lupakan token. File di Drive dan kalender di Google tetap ada (milik user)."""
    user = me(request)
    acct = account_of(user)
    if acct:
        revoke(acct)
        acct.delete()
        DriveFolder.objects.filter(user=user).delete()
        ClassSession.objects.filter(user=user).update(gcal_event_id=None)
        Task.objects.filter(user=user).update(gcal_event_id=None, gcal_pending=True)
        FileItem.objects.filter(user=user).update(drive_status=None)
    return 204, None


@router.post("/drive/sync")
def sync_drive(request: HttpRequest):
    _require_configured()
    with client_for(me(request), settings.GOOGLE_DRIVE_SCOPE) as g:
        if g is None:
            raise HttpError(409, "Google Drive belum terhubung.")
        try:
            return drive.sync_all(g, g.acct)
        except GoogleError as e:
            _fail(e)


@router.post("/calendar/sync")
def sync_calendar(request: HttpRequest):
    _require_configured()
    with client_for(me(request), settings.GOOGLE_CALENDAR_SCOPE) as g:
        if g is None:
            raise HttpError(409, "Google Calendar belum terhubung.")
        try:
            return calendar.sync_all(g, g.acct)
        except GoogleError as e:
            _fail(e)


@router.post("/calendar/pull")
def pull_calendar(request: HttpRequest):
    """Read remote edits and retry unsent updates without rewriting every event."""
    _require_configured()
    user = me(request)
    with client_for(user, settings.GOOGLE_CALENDAR_SCOPE) as g:
        if g is None:
            raise HttpError(409, "Google Calendar belum terhubung.")
        try:
            result = calendar.pull(g, g.acct)
            for s in ClassSession.objects.select_related("course").filter(user=user):
                if s.gcal_pending or (s.synced and not s.gcal_event_id):
                    calendar.push(g, g.acct, s)
            for t in Task.objects.filter(user=user):
                if t.gcal_pending or not t.gcal_event_id:
                    calendar.push_task(g, g.acct, t)
            return result
        except GoogleError as e:
            _fail(e)
