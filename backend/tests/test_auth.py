"""Tes login SSO UI. Server CAS dipalsukan (monkeypatch) supaya tes tidak memanggil sso.ui.ac.id."""

import pytest

from app import auth
from app.config import settings

CAS_OK = """<cas:serviceResponse xmlns:cas="http://www.yale.edu/tp/cas">
  <cas:authenticationSuccess>
    <cas:user>budi.santoso</cas:user>
    <cas:attributes>
      <cas:nama>BUDI SANTOSO</cas:nama>
      <cas:npm>2506123456</cas:npm>
      <cas:peran_user>mahasiswa</cas:peran_user>
    </cas:attributes>
  </cas:authenticationSuccess>
</cas:serviceResponse>"""

CAS_FAIL = """<cas:serviceResponse xmlns:cas="http://www.yale.edu/tp/cas">
  <cas:authenticationFailure code="INVALID_TICKET">Ticket tidak dikenal</cas:authenticationFailure>
</cas:serviceResponse>"""


def test_parse_cas_success_and_failure():
    ok = auth.parse_cas_response(CAS_OK)
    assert ok["username"] == "budi.santoso"
    assert ok["attributes"]["npm"] == "2506123456"
    assert auth.parse_cas_response(CAS_FAIL) is None
    assert auth.parse_cas_response("bukan xml") is None


def test_login_redirects_to_cas_with_fixed_service(client):
    r = client.get("/api/auth/login?next=/my-file", follow_redirects=False)
    assert r.status_code == 307
    loc = r.headers["location"]
    assert loc.startswith(f"{settings.sso_cas_url}/login?service=")
    assert "%2Fapi%2Fauth%2Fcallback" in loc


def test_callback_creates_user_session_and_redirects(client, monkeypatch):
    monkeypatch.setattr(auth, "validate_ticket", lambda t: auth.parse_cas_response(CAS_OK))
    client.cookies.set(auth.NEXT_COOKIE, "/my-file")
    r = client.get("/api/auth/callback?ticket=ST-1", follow_redirects=False)
    assert r.status_code == 307
    assert r.headers["location"] == f"{settings.frontend_url}/my-file"
    assert auth.SESSION_COOKIE in r.headers["set-cookie"]
    assert "HttpOnly" in r.headers["set-cookie"]

    me = client.get("/api/me").json()
    assert me["username"] == "budi.santoso"
    assert me["name"] == "Budi Santoso"
    # user baru: TANPA matkul contoh (matkul datang dari jadwal/“+ Matkul baru”), tipe dokumen cuma Materi + Soal
    assert client.get("/api/courses").json() == []
    assert [t["name"] for t in client.get("/api/doc-types").json()] == ["Materi", "Soal"]
    assert [t["name"] for t in client.get("/api/class-types").json()] == ["Kuliah", "Praktikum", "Tutorial", "Asistensi"]
    assert client.get("/api/sessions").json() == []
    assert client.get("/api/files").json() == []


def test_callback_invalid_ticket_does_not_login(client, monkeypatch):
    monkeypatch.setattr(auth, "validate_ticket", lambda t: None)
    r = client.get("/api/auth/callback?ticket=ST-bad", follow_redirects=False)
    assert "login=gagal" in r.headers["location"]
    assert auth.SESSION_COOKIE not in r.headers.get("set-cookie", "")


def test_next_cannot_redirect_off_site(client, monkeypatch):
    monkeypatch.setattr(auth, "validate_ticket", lambda t: auth.parse_cas_response(CAS_OK))
    client.cookies.set(auth.NEXT_COOKIE, "//evil.com")
    r = client.get("/api/auth/callback?ticket=ST-1", follow_redirects=False)
    assert r.headers["location"] == f"{settings.frontend_url}/dashboard"


def test_users_are_isolated(client, monkeypatch):
    monkeypatch.setattr(auth, "validate_ticket", lambda t: auth.parse_cas_response(CAS_OK))
    client.get("/api/auth/callback?ticket=ST-1", follow_redirects=False)
    client.post("/api/courses", json={"name": "Kuliah Budi", "tone": "violet"})
    client.cookies.clear()  # kembali ke akun demo
    names = [c["name"] for c in client.get("/api/courses").json()]
    assert "Kuliah Budi" not in names


def test_tampered_cookie_is_rejected(client):
    client.cookies.set(auth.SESSION_COOKIE, "token-palsu")
    assert client.get("/api/me").json()["username"] == "nadia.rahma"  # jatuh ke demo (dev)


def test_401_when_demo_disabled(client, monkeypatch):
    object.__setattr__(settings, "allow_demo_user", False)
    try:
        assert client.get("/api/me").status_code == 401
    finally:
        object.__setattr__(settings, "allow_demo_user", True)


def test_logout_clears_cookie(client):
    r = client.post("/api/auth/logout")
    assert r.json()["ok"] is True
    assert "ssoLogoutUrl" in r.json()
