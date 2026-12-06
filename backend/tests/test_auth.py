"""Tes login SSO UI. Server CAS dipalsukan (monkeypatch) supaya tes tidak memanggil sso.ui.ac.id."""

from django.conf import settings

from accounts import cas
from accounts.api import NEXT_COOKIE

SESSION_COOKIE = settings.SESSION_COOKIE_NAME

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
    ok = cas.parse_cas_response(CAS_OK)
    assert ok["username"] == "budi.santoso"
    assert ok["attributes"]["npm"] == "2506123456"
    assert cas.parse_cas_response(CAS_FAIL) is None
    assert cas.parse_cas_response("bukan xml") is None


def test_login_redirects_to_cas_with_fixed_service(client):
    r = client.get("/api/auth/login?next=/my-file", follow_redirects=False)
    assert r.status_code == 302
    loc = r.headers["location"]
    assert loc.startswith(f"{settings.SSO_CAS_URL}/login?service=")
    assert "%2Fapi%2Fauth%2Fcallback" in loc


def test_callback_creates_user_session_and_redirects(client, monkeypatch):
    monkeypatch.setattr(cas, "validate_ticket", lambda t: cas.parse_cas_response(CAS_OK))
    client.cookies.set(NEXT_COOKIE, "/my-file")
    r = client.get("/api/auth/callback?ticket=ST-1", follow_redirects=False)
    assert r.status_code == 302
    assert r.headers["location"] == f"{settings.FRONTEND_URL}/my-file"
    assert SESSION_COOKIE in r.headers["set-cookie"]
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
    monkeypatch.setattr(cas, "validate_ticket", lambda t: None)
    r = client.get("/api/auth/callback?ticket=ST-bad", follow_redirects=False)
    assert "login=gagal" in r.headers["location"]
    assert SESSION_COOKIE not in r.headers.get("set-cookie", "")


def test_next_cannot_redirect_off_site(client, monkeypatch):
    monkeypatch.setattr(cas, "validate_ticket", lambda t: cas.parse_cas_response(CAS_OK))
    client.cookies.set(NEXT_COOKIE, "//evil.com")
    r = client.get("/api/auth/callback?ticket=ST-1", follow_redirects=False)
    assert r.headers["location"] == f"{settings.FRONTEND_URL}/dashboard"


def test_users_are_isolated(client, monkeypatch):
    monkeypatch.setattr(cas, "validate_ticket", lambda t: cas.parse_cas_response(CAS_OK))
    client.get("/api/auth/callback?ticket=ST-1", follow_redirects=False)
    client.post("/api/courses", json={"name": "Kuliah Budi", "tone": "violet"})
    client.cookies.clear()  # kembali ke akun demo
    names = [c["name"] for c in client.get("/api/courses").json()]
    assert "Kuliah Budi" not in names


def test_tampered_cookie_is_rejected(client):
    client.cookies.set(SESSION_COOKIE, "token-palsu")
    assert client.get("/api/me").json()["username"] == "nadia.rahma"  # jatuh ke demo (dev)


def test_401_when_demo_disabled(client, settings):
    settings.ALLOW_DEMO_USER = False
    r = client.get("/api/me")
    assert r.status_code == 401 and "SSO UI" in r.json()["detail"]
    assert client.get("/api/health").status_code == 200  # public


def test_logout_clears_cookie(client, monkeypatch, settings):
    monkeypatch.setattr(cas, "validate_ticket", lambda t: cas.parse_cas_response(CAS_OK))
    client.get("/api/auth/callback?ticket=ST-1", follow_redirects=False)
    assert client.get("/api/me").json()["username"] == "budi.santoso"
    r = client.post("/api/auth/logout")
    assert r.json()["ok"] is True
    assert "ssoLogoutUrl" in r.json()
    settings.ALLOW_DEMO_USER = False
    assert client.get("/api/me").status_code == 401  # the session is really gone


def test_login_sets_next_cookie_but_never_off_site(client):
    r = client.get("/api/auth/login?next=https://evil.com", follow_redirects=False)
    assert r.status_code == 302 and "/dashboard" in r.headers["set-cookie"] and "evil" not in r.headers["set-cookie"]
