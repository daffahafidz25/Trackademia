"""Hubungkan / putuskan Google, status koneksi, dan sinkron manual Drive & Calendar."""

from typing import Literal
from urllib.parse import urlencode

from fastapi import APIRouter, HTTPException, Response
from fastapi.responses import RedirectResponse
from itsdangerous import BadSignature, URLSafeTimedSerializer
from pydantic import BaseModel

from ..config import settings
from ..deps import DB, CurrentUser
from ..google import account_of, calendar, client_for, drive
from ..google.client import GoogleClient, GoogleError, authorization_url, exchange_code, has_scope, revoke, save_tokens
from ..models import ClassSession, DriveFolder, FileItem, Task, aware

router = APIRouter(prefix="/api/google", tags=["google"])
_state = URLSafeTimedSerializer(settings.secret_key, salt="trackademia-google-oauth")


class ServiceStatus(BaseModel):
    connected: bool
    url: str | None = None
    lastSync: str | None = None


class GoogleStatus(BaseModel):
    configured: bool
    email: str | None = None
    drive: ServiceStatus
    calendar: ServiceStatus


def _safe_next(path: str | None, fallback: str) -> str:
    return path if path and path.startswith("/") and not path.startswith("//") and "\\" not in path else fallback


def _scope(service: str) -> str:
    return settings.google_drive_scope if service == "drive" else settings.google_calendar_scope


def _require_configured() -> None:
    if not settings.google_configured:
        raise HTTPException(503, "Integrasi Google belum dikonfigurasi di server (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET).")


def _fail(e: GoogleError):
    raise HTTPException(e.status if e.status in (400, 401) else 502, e.message)


@router.get("/status", response_model=GoogleStatus)
def status(db: DB, user: CurrentUser):
    acct = account_of(db, user) if settings.google_configured else None
    root = db.query(DriveFolder).filter_by(user_id=user.id, key="root").one_or_none()
    return GoogleStatus(
        configured=settings.google_configured,
        email=acct.email if acct else None,
        drive=ServiceStatus(
            connected=has_scope(acct, settings.google_drive_scope),
            url=drive.folder_url(root.folder_id) if root else None,
            lastSync=aware(acct.drive_synced_at).isoformat() if acct and acct.drive_synced_at else None,
        ),
        calendar=ServiceStatus(
            connected=has_scope(acct, settings.google_calendar_scope),
            url=calendar.calendar_url(acct.calendar_id) if acct else None,
            lastSync=aware(acct.calendar_synced_at).isoformat() if acct and acct.calendar_synced_at else None,
        ),
    )


@router.get("/connect")
def connect(user: CurrentUser, service: Literal["drive", "calendar", "all"] = "all", next: str | None = None):
    """Arahkan browser ke layar izin Google. Dibuka sebagai navigasi biasa (bukan fetch)."""
    _require_configured()
    scopes = [settings.google_drive_scope, settings.google_calendar_scope] if service == "all" else [_scope(service)]
    dest = _safe_next(next, "/jadwal" if service == "calendar" else "/my-file")
    state = _state.dumps({"uid": user.id, "next": dest, "service": service})
    return RedirectResponse(authorization_url(scopes, state))


@router.get("/callback")
def callback(db: DB, state: str = "", code: str | None = None, error: str | None = None):
    """Google mengembalikan user ke sini. Tukar code → token, simpan, lalu siapkan folder/kalender."""
    try:
        data = _state.loads(state, max_age=600)
    except BadSignature:
        return RedirectResponse(f"{settings.frontend_url}/my-file?{urlencode({'google': 'gagal'})}")
    dest, service = data["next"], data["service"]
    back = lambda result: RedirectResponse(f"{settings.frontend_url}{dest}?{urlencode({'google': result, 'layanan': service})}")  # noqa: E731
    if error or not code:
        return back("batal")
    try:
        acct = save_tokens(db, data["uid"], exchange_code(code))
        with GoogleClient(db, acct) as g:
            # bootstrap so the user immediately sees the folder / calendar in Google
            if has_scope(acct, settings.google_drive_scope) and service in ("drive", "all"):
                drive.sync_all(g, db, acct)
            if has_scope(acct, settings.google_calendar_scope) and service in ("calendar", "all"):
                calendar.sync_all(g, db, acct)
    except GoogleError:
        return back("gagal")
    return back("terhubung")


@router.post("/disconnect", status_code=204)
def disconnect(db: DB, user: CurrentUser):
    """Cabut izin & lupakan token. File di Drive dan kalender di Google tetap ada (milik user)."""
    acct = account_of(db, user)
    if acct:
        revoke(acct)
        db.delete(acct)
        db.query(DriveFolder).filter_by(user_id=user.id).delete()
        db.query(ClassSession).filter_by(user_id=user.id).update({ClassSession.gcal_event_id: None})
        db.query(Task).filter_by(user_id=user.id).update({Task.gcal_event_id: None, Task.gcal_pending: True})
        db.query(FileItem).filter_by(user_id=user.id).update({FileItem.drive_status: None})
        db.commit()
    return Response(status_code=204)


@router.post("/drive/sync")
def sync_drive(db: DB, user: CurrentUser):
    _require_configured()
    with client_for(db, user, settings.google_drive_scope) as g:
        if g is None:
            raise HTTPException(409, "Google Drive belum terhubung.")
        try:
            return drive.sync_all(g, db, g.acct)
        except GoogleError as e:
            _fail(e)


@router.post("/calendar/sync")
def sync_calendar(db: DB, user: CurrentUser):
    _require_configured()
    with client_for(db, user, settings.google_calendar_scope) as g:
        if g is None:
            raise HTTPException(409, "Google Calendar belum terhubung.")
        try:
            return calendar.sync_all(g, db, g.acct)
        except GoogleError as e:
            _fail(e)


@router.post("/calendar/pull")
def pull_calendar(db: DB, user: CurrentUser):
    """Read remote edits and retry unsent deadline updates without rewriting every event."""
    _require_configured()
    with client_for(db, user, settings.google_calendar_scope) as g:
        if g is None:
            raise HTTPException(409, "Google Calendar belum terhubung.")
        try:
            result = calendar.pull(g, db, g.acct)
            for s in db.query(ClassSession).filter_by(user_id=user.id).all():
                if s.gcal_pending or (s.synced and not s.gcal_event_id):
                    calendar.push(g, g.acct, s)
            for t in db.query(Task).filter_by(user_id=user.id).all():
                if t.gcal_pending or not t.gcal_event_id:
                    calendar.push_task(g, g.acct, t)
            return result
        except GoogleError as e:
            _fail(e)
