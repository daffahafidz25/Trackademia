"""Google OAuth 2.0 + thin authenticated HTTP client (no Google SDK needed — plain REST via httpx).

- Tokens are encrypted at rest with Fernet (key derived from SECRET_KEY).
- Access tokens are refreshed automatically with the stored refresh token.
- Tests swap `transport` for an httpx.MockTransport, so nothing ever reaches Google.
"""

import base64
import hashlib
from datetime import UTC, datetime, timedelta
from typing import Any
from urllib.parse import urlencode

import httpx
from cryptography.fernet import Fernet, InvalidToken
from django.conf import settings

from ..models import GoogleAccount

AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
TOKEN_URL = "https://oauth2.googleapis.com/token"
REVOKE_URL = "https://oauth2.googleapis.com/revoke"
USERINFO_URL = "https://openidconnect.googleapis.com/v1/userinfo"
BASE_SCOPES = ("openid", "email")

#: replaced by httpx.MockTransport in tests
transport: httpx.BaseTransport | None = None


class GoogleError(Exception):
    """A Google API call failed; `message` is safe to show to the user (Indonesian)."""

    def __init__(self, message: str, status: int = 502):
        super().__init__(message)
        self.message = message
        self.status = status


def configured() -> bool:
    return bool(settings.GOOGLE_CLIENT_ID and settings.GOOGLE_CLIENT_SECRET)


def callback_url() -> str:
    return settings.GOOGLE_REDIRECT_URI or f"{settings.BACKEND_URL}/api/google/callback"


def _http() -> httpx.Client:
    return httpx.Client(transport=transport, timeout=30)


# ───────────────────────────── token encryption ─────────────────────────────
def _fernet() -> Fernet:
    key = hashlib.sha256(f"trackademia-google:{settings.SECRET_KEY}".encode()).digest()
    return Fernet(base64.urlsafe_b64encode(key))


def encrypt(value: str) -> str:
    return _fernet().encrypt(value.encode()).decode()


def decrypt(value: str) -> str:
    try:
        return _fernet().decrypt(value.encode()).decode()
    except InvalidToken as e:  # SECRET_KEY changed → stored tokens unreadable, user must reconnect
        raise GoogleError("Koneksi Google kedaluwarsa. Hubungkan ulang akun Google kamu.", 401) from e


# ───────────────────────────── OAuth flow ─────────────────────────────
def authorization_url(scopes: list[str], state: str) -> str:
    params = {
        "client_id": settings.GOOGLE_CLIENT_ID,
        "redirect_uri": callback_url(),
        "response_type": "code",
        "scope": " ".join([*BASE_SCOPES, *scopes]),
        "access_type": "offline",  # → refresh token
        "include_granted_scopes": "true",  # incremental: Drive lalu Calendar tetap satu token
        "prompt": "consent",  # always return a refresh token covering every granted scope
        "state": state,
    }
    return f"{AUTH_URL}?{urlencode(params)}"


def exchange_code(code: str) -> dict[str, Any]:
    with _http() as http:
        res = http.post(
            TOKEN_URL,
            data={
                "code": code,
                "client_id": settings.GOOGLE_CLIENT_ID,
                "client_secret": settings.GOOGLE_CLIENT_SECRET,
                "redirect_uri": callback_url(),
                "grant_type": "authorization_code",
            },
        )
        if res.status_code != 200:
            raise GoogleError("Google menolak permintaan izin. Coba hubungkan lagi.", 400)
        tokens = res.json()
        info = http.get(USERINFO_URL, headers={"Authorization": f"Bearer {tokens['access_token']}"})
        tokens["email"] = info.json().get("email", "") if info.status_code == 200 else ""
    return tokens


def save_tokens(user_id: int, tokens: dict[str, Any]) -> GoogleAccount:
    expires = datetime.now(UTC) + timedelta(seconds=int(tokens.get("expires_in", 3600)) - 60)
    acct = GoogleAccount.objects.filter(user_id=user_id).first()
    if acct is None:
        acct = GoogleAccount(user_id=user_id, email=tokens.get("email", ""), scopes="", access_token_enc="", expires_at=expires)
    acct.email = tokens.get("email") or acct.email
    acct.access_token_enc = encrypt(tokens["access_token"])
    if tokens.get("refresh_token"):
        acct.refresh_token_enc = encrypt(tokens["refresh_token"])
    granted = set((acct.scopes or "").split()) | set(tokens.get("scope", "").split())
    acct.scopes = " ".join(sorted(granted))
    acct.expires_at = expires
    acct.save()
    return acct


def revoke(acct: GoogleAccount) -> None:
    token = acct.refresh_token_enc or acct.access_token_enc
    try:
        with _http() as http:
            http.post(REVOKE_URL, params={"token": decrypt(token)})
    except (httpx.HTTPError, GoogleError):
        pass  # best effort — we forget the tokens either way


def has_scope(acct: GoogleAccount | None, scope: str) -> bool:
    return acct is not None and acct.has_scope(scope)


# ───────────────────────────── authenticated client ─────────────────────────────
class GoogleClient:
    """Calls Google APIs on behalf of one user; refreshes and persists the access token when needed."""

    def __init__(self, acct: GoogleAccount):
        self.acct = acct
        self.http = _http()

    def __enter__(self):
        return self

    def __exit__(self, *_):
        self.http.close()

    def _token(self) -> str:
        expires = self.acct.expires_at if self.acct.expires_at.tzinfo else self.acct.expires_at.replace(tzinfo=UTC)
        if expires <= datetime.now(UTC):
            self._refresh()
        return decrypt(self.acct.access_token_enc)

    def _refresh(self) -> None:
        if not self.acct.refresh_token_enc:
            raise GoogleError("Koneksi Google kedaluwarsa. Hubungkan ulang akun Google kamu.", 401)
        res = self.http.post(
            TOKEN_URL,
            data={
                "client_id": settings.GOOGLE_CLIENT_ID,
                "client_secret": settings.GOOGLE_CLIENT_SECRET,
                "refresh_token": decrypt(self.acct.refresh_token_enc),
                "grant_type": "refresh_token",
            },
        )
        if res.status_code != 200:
            raise GoogleError("Izin Google dicabut atau kedaluwarsa. Hubungkan ulang akun Google kamu.", 401)
        data = res.json()
        self.acct.access_token_enc = encrypt(data["access_token"])
        self.acct.expires_at = datetime.now(UTC) + timedelta(seconds=int(data.get("expires_in", 3600)) - 60)
        self.acct.save(update_fields=["access_token_enc", "expires_at"])

    def request(self, method: str, url: str, **kw) -> httpx.Response:
        for attempt in (1, 2):
            try:
                headers = {**kw.pop("headers", {}), "Authorization": f"Bearer {self._token()}"}
                res = self.http.request(method, url, headers=headers, **kw)
            except httpx.RequestError as e:
                raise GoogleError("Tidak bisa terhubung ke Google. Coba lagi.", 502) from e
            if res.status_code == 401 and attempt == 1:
                self.acct.expires_at = datetime.now(UTC) - timedelta(seconds=1)  # force refresh, retry once
                kw["headers"] = {k: v for k, v in headers.items() if k != "Authorization"}
                continue
            if res.status_code >= 400 and res.status_code != 404:
                raise GoogleError(f"Google API error ({res.status_code}). Coba sinkron lagi sebentar.", 502)
            return res
        raise GoogleError("Tidak bisa terhubung ke Google.", 502)  # pragma: no cover
