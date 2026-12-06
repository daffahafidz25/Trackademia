"""/api/auth (SSO UI login) and /api/profile."""

from urllib.parse import urlencode

from django.conf import settings
from django.contrib.auth import login as django_login
from django.contrib.auth import logout as django_logout
from django.db import IntegrityError, transaction
from django.http import HttpRequest, HttpResponseRedirect
from ninja import Router
from ninja.errors import HttpError

from core.auth import me

from . import cas
from .models import User
from .onboarding import seed_user
from .schemas import HandleCheck, LogoutOut, ProfileIn, SemesterIn, UserOut, check_handle

auth_router = Router(tags=["auth"], by_alias=True)
profile_router = Router(tags=["profil"], by_alias=True)

NEXT_COOKIE = "trackademia_next"
BACKEND = "django.contrib.auth.backends.ModelBackend"


def _failed() -> HttpResponseRedirect:
    return HttpResponseRedirect(f"{settings.FRONTEND_URL}/?{urlencode({'login': 'gagal'})}")


@transaction.atomic
def upsert_user(info: dict) -> User:
    """Find the SSO account, or create it with the starter catalogue (no sample data)."""
    user = User.objects.filter(username=info["username"]).first()
    if user is None:
        user = User.objects.create_user(info["username"], cas.display_name(info))
        seed_user(user, demo=False)
    return user


# ───────────────────────────── SSO UI ─────────────────────────────
@auth_router.get("/login", auth=None, include_in_schema=True)
def login(request: HttpRequest, next: str | None = None):
    """Mulai login: arahkan browser ke halaman SSO UI."""
    res = HttpResponseRedirect(cas.login_url())
    res.set_cookie(NEXT_COOKIE, cas.safe_next(next), max_age=600, httponly=True, samesite="Lax", secure=settings.SESSION_COOKIE_SECURE)
    return res


@auth_router.get("/callback", auth=None)
def callback(request: HttpRequest, ticket: str | None = None):
    """SSO UI mengembalikan user ke sini dengan ?ticket=… — validasi, lalu buat sesi Django."""
    dest = cas.safe_next(request.COOKIES.get(NEXT_COOKIE))
    if not ticket:
        return _failed()
    info = cas.validate_ticket(ticket)
    if info is None:
        return _failed()
    user = upsert_user(info)
    django_login(request, user, backend=BACKEND)  # new session id + cookie (trackademia_session)
    res = HttpResponseRedirect(settings.FRONTEND_URL + dest)
    res.delete_cookie(NEXT_COOKIE)
    return res


@auth_router.post("/logout", response=LogoutOut, auth=None)
def logout(request: HttpRequest):
    django_logout(request)  # session row deleted, cookie cleared by the session middleware
    return LogoutOut(ok=True, sso_logout_url=cas.logout_url())


@auth_router.get("/me", response=UserOut)
def auth_me(request: HttpRequest):
    return me(request)


# ───────────────────────────── profil ─────────────────────────────
def _taken(handle: str, exclude_id: int) -> bool:
    return User.objects.filter(handle=handle).exclude(id=exclude_id).exists()


@profile_router.get("", response=UserOut)
def get_profile(request: HttpRequest):
    return me(request)


@profile_router.get("/handle-available", response=HandleCheck)
def handle_available(request: HttpRequest, handle: str):
    """Cek username untuk umpan balik langsung di form (aturan format sama dengan saat simpan)."""
    try:
        clean = check_handle(handle)
    except ValueError as e:
        return HandleCheck(handle=handle, available=False, reason=str(e))
    if _taken(clean, me(request).id):
        return HandleCheck(handle=clean, available=False, reason=f"@{clean} sudah dipakai.")
    return HandleCheck(handle=clean, available=True)


@profile_router.put("", response=UserOut)
def save_profile(request: HttpRequest, body: ProfileIn):
    """Simpan profil (setup pertama maupun edit). Username SSO tidak berubah."""
    user = me(request)
    taken = HttpError(409, f"Username @{body.handle} sudah dipakai. Coba yang lain.")
    if _taken(body.handle, user.id):
        raise taken
    user.name, user.handle, user.bio, user.major, user.angkatan = body.name, body.handle, body.bio, body.major or "", body.angkatan
    try:
        with transaction.atomic():
            user.save(update_fields=["name", "handle", "bio", "major", "angkatan"])
    except IntegrityError:  # two people claiming the same handle at the same moment
        raise taken from None
    return user


@profile_router.put("/semester", response=UserOut)
def save_semester(request: HttpRequest, body: SemesterIn):
    """Masa perkuliahan (Pengaturan → Akademik): "Minggu ke-X dari Y" di Jadwal, .ics, dan Google Calendar ikut tanggal ini."""
    user = me(request)
    user.semester_start, user.semester_end = body.start, body.end
    user.save(update_fields=["semester_start", "semester_end"])
    # the recurring Google Calendar events start/stop on these dates — re-send the synced ones
    from schedule.services import sync_gcal

    for s in user.class_sessions.filter(synced=True):
        sync_gcal(user, s)
    return user
