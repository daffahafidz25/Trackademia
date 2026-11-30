"""Login SSO UI lewat protokol CAS 2.0.

Alur: /api/auth/login -> sso.ui.ac.id/cas2/login -> /api/auth/callback?ticket=ST-... ->
validasi ticket di server (serviceValidate) -> buat/cari user -> set cookie sesi (HttpOnly) -> redirect ke front-end.
"""

import xml.etree.ElementTree as ET
from urllib.parse import quote, urlencode

import httpx
from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import RedirectResponse
from itsdangerous import BadSignature, URLSafeTimedSerializer
from sqlalchemy import select

from .config import settings
from .deps import DB, CurrentUser
from .models import User
from .schemas import UserOut
from .seed import seed_user

router = APIRouter(prefix="/api/auth", tags=["auth"])

SESSION_COOKIE = "trackademia_session"
NEXT_COOKIE = "trackademia_next"
CAS_NS = {"cas": "http://www.yale.edu/tp/cas"}

_signer = URLSafeTimedSerializer(settings.secret_key, salt="trackademia-session")


# ───────────── sesi (cookie bertanda tangan) ─────────────
def make_session_token(user_id: int) -> str:
    return _signer.dumps({"uid": user_id})


def read_session_token(token: str | None) -> int | None:
    if not token:
        return None
    try:
        return _signer.loads(token, max_age=settings.session_days * 86400)["uid"]
    except (BadSignature, KeyError):
        return None


def _service_url() -> str:
    # Harus IDENTIK saat login & saat validasi ticket, jadi dibuat tetap (tanpa query string).
    return f"{settings.backend_url}/api/auth/callback"


def _safe_next(path: str | None) -> str:
    """Hanya izinkan path relatif di front-end (cegah open redirect)."""
    if path and path.startswith("/") and not path.startswith("//") and "\\" not in path:
        return path
    return "/dashboard"


# ───────────── validasi ticket CAS ─────────────
def parse_cas_response(xml_text: str) -> dict | None:
    """Kembalikan {"username", "attributes"} bila sukses, None bila ticket tidak valid."""
    try:
        root = ET.fromstring(xml_text)
    except ET.ParseError:
        return None
    ok = root.find("cas:authenticationSuccess", CAS_NS)
    if ok is None:
        return None
    username = (ok.findtext("cas:user", default="", namespaces=CAS_NS) or "").strip()
    if not username:
        return None
    attrs: dict[str, str] = {}
    box = ok.find("cas:attributes", CAS_NS)
    if box is not None:
        for el in box:
            attrs[el.tag.split("}")[-1]] = (el.text or "").strip()
    return {"username": username, "attributes": attrs}


def validate_ticket(ticket: str) -> dict | None:
    try:
        res = httpx.get(
            f"{settings.sso_cas_url}/serviceValidate",
            params={"ticket": ticket, "service": _service_url()},
            timeout=10,
        )
    except httpx.HTTPError:
        raise HTTPException(502, "Tidak bisa menghubungi server SSO UI. Coba lagi sebentar.")
    return parse_cas_response(res.text)


def upsert_user(db: DB, info: dict) -> User:
    username = info["username"]
    attrs = info["attributes"]
    name = attrs.get("nama") or attrs.get("ldap_cn") or username
    user = db.scalar(select(User).where(User.username == username))
    if user is None:
        user = User(username=username, name=name.title() if name.isupper() else name, major="")
        db.add(user)
        db.flush()
        seed_user(db, user, demo=False)  # katalog default saja, tanpa data contoh
    db.commit()
    return user


# ───────────── endpoint ─────────────
@router.get("/login")
def login(next: str | None = None):
    """Mulai login: arahkan browser ke halaman SSO UI."""
    res = RedirectResponse(f"{settings.sso_cas_url}/login?service={quote(_service_url(), safe='')}")
    res.set_cookie(NEXT_COOKIE, _safe_next(next), max_age=600, httponly=True, samesite="lax", secure=settings.cookie_secure)
    return res


@router.get("/callback")
def callback(request: Request, db: DB, ticket: str | None = None):
    """SSO UI mengembalikan user ke sini dengan ?ticket=… — validasi, lalu buat sesi."""
    dest = _safe_next(request.cookies.get(NEXT_COOKIE))
    if not ticket:
        return RedirectResponse(f"{settings.frontend_url}/?{urlencode({'login': 'gagal'})}")
    info = validate_ticket(ticket)
    if info is None:
        return RedirectResponse(f"{settings.frontend_url}/?{urlencode({'login': 'gagal'})}")
    user = upsert_user(db, info)
    res = RedirectResponse(settings.frontend_url + dest)
    res.set_cookie(
        SESSION_COOKIE,
        make_session_token(user.id),
        max_age=settings.session_days * 86400,
        httponly=True,
        samesite=settings.cookie_samesite,
        secure=settings.cookie_secure,
    )
    res.delete_cookie(NEXT_COOKIE)
    return res


@router.post("/logout")
def logout():
    from fastapi.responses import JSONResponse

    res = JSONResponse({"ok": True, "ssoLogoutUrl": f"{settings.sso_cas_url}/logout"})
    res.delete_cookie(SESSION_COOKIE, samesite=settings.cookie_samesite, secure=settings.cookie_secure)
    return res


@router.get("/me", response_model=UserOut)
def auth_me(user: CurrentUser):
    return user
