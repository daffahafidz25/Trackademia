"""Tes profil: setup username/bio, validasi, keunikan, dan migrasi kolom untuk DB lama."""

from sqlalchemy import create_engine, inspect, text

from app import auth
from app.db import Base, ensure_columns

CAS = """<cas:serviceResponse xmlns:cas="http://www.yale.edu/tp/cas"><cas:authenticationSuccess>
<cas:user>{u}</cas:user><cas:attributes><cas:nama>{n}</cas:nama></cas:attributes>
</cas:authenticationSuccess></cas:serviceResponse>"""

BODY = {"name": "Budi Santoso", "handle": "budi", "bio": "Suka ngoding.", "major": "Sistem Informasi", "angkatan": 2025}


def login_as(client, monkeypatch, username, nama):
    monkeypatch.setattr(auth, "validate_ticket", lambda t: auth.parse_cas_response(CAS.format(u=username, n=nama)))
    client.cookies.clear()
    client.get("/api/auth/callback?ticket=ST-1", follow_redirects=False)


def test_demo_user_already_has_profile(client):
    me = client.get("/api/me").json()
    assert me["profileDone"] is True and me["handle"] == "nadia"


def test_new_sso_user_needs_setup_then_done(client, monkeypatch):
    login_as(client, monkeypatch, "budi.santoso", "BUDI SANTOSO")
    me = client.get("/api/profile").json()
    assert me["profileDone"] is False and me["handle"] is None and me["bio"] == ""

    r = client.put("/api/profile", json=BODY)
    assert r.status_code == 200
    out = r.json()
    assert out["handle"] == "budi" and out["bio"] == "Suka ngoding." and out["angkatan"] == 2025
    assert out["profileDone"] is True
    assert out["username"] == "budi.santoso"  # identitas SSO tidak berubah
    assert client.get("/api/me").json()["profileDone"] is True


def test_handle_normalized_and_validated(client, monkeypatch):
    login_as(client, monkeypatch, "budi.santoso", "BUDI")
    assert client.put("/api/profile", json={**BODY, "handle": "@Budi.S"}).json()["handle"] == "budi.s"
    for bad in ["ab", "a" * 21, "bud i", "budi!", ".budi", "budi_", "bu..di", "admin", "Budi$"]:
        assert client.put("/api/profile", json={**BODY, "handle": bad}).status_code == 422, bad


def test_handle_must_be_unique_across_users(client, monkeypatch):
    login_as(client, monkeypatch, "budi.santoso", "BUDI")
    assert client.put("/api/profile", json=BODY).status_code == 200
    login_as(client, monkeypatch, "sari.dewi", "SARI")
    r = client.put("/api/profile", json={**BODY, "name": "Sari Dewi", "handle": "BUDI"})
    assert r.status_code == 409 and "sudah dipakai" in r.json()["detail"]
    assert client.put("/api/profile", json={**BODY, "name": "Sari Dewi", "handle": "sari"}).status_code == 200


def test_keep_own_handle_when_editing(client, monkeypatch):
    login_as(client, monkeypatch, "budi.santoso", "BUDI")
    client.put("/api/profile", json=BODY)
    r = client.put("/api/profile", json={**BODY, "bio": "Bio baru"})
    assert r.status_code == 200 and r.json()["bio"] == "Bio baru"


def test_handle_available_endpoint(client, monkeypatch):
    login_as(client, monkeypatch, "budi.santoso", "BUDI")
    client.put("/api/profile", json=BODY)
    login_as(client, monkeypatch, "sari.dewi", "SARI")
    assert client.get("/api/profile/handle-available?handle=budi").json()["available"] is False
    assert client.get("/api/profile/handle-available?handle=sari").json()["available"] is True
    bad = client.get("/api/profile/handle-available?handle=a").json()
    assert bad["available"] is False and bad["reason"]


def test_optional_fields_and_limits(client, monkeypatch):
    login_as(client, monkeypatch, "budi.santoso", "BUDI")
    ok = client.put("/api/profile", json={"name": "Budi", "handle": "budi"})
    assert ok.status_code == 200 and ok.json()["bio"] == "" and ok.json()["angkatan"] is None
    assert client.put("/api/profile", json={**BODY, "bio": "x" * 281}).status_code == 422
    assert client.put("/api/profile", json={**BODY, "angkatan": 1999}).status_code == 422
    assert client.put("/api/profile", json={**BODY, "name": " "}).status_code == 422


def test_ensure_columns_upgrades_old_database(tmp_path):
    """DB yang dibuat sebelum fitur profil (tabel users tanpa kolom baru) harus bisa di-upgrade tanpa kehilangan data."""
    eng = create_engine(f"sqlite:///{tmp_path / 'old.db'}")
    with eng.begin() as c:
        c.execute(text("CREATE TABLE users (id INTEGER PRIMARY KEY, username VARCHAR(64) UNIQUE, name VARCHAR(120), major VARCHAR(120), created_at DATETIME)"))
        c.execute(text("INSERT INTO users (username, name, major) VALUES ('lama', 'User Lama', '')"))
    Base.metadata.create_all(eng)  # tabel lain dibuat, users dibiarkan
    ensure_columns(eng)
    ensure_columns(eng)  # idempoten
    cols = {c["name"] for c in inspect(eng).get_columns("users")}
    assert {"handle", "bio", "angkatan"} <= cols
    with eng.begin() as c:
        assert c.execute(text("SELECT name FROM users WHERE username='lama'")).scalar() == "User Lama"
        c.execute(text("UPDATE users SET handle='x1' WHERE username='lama'"))
        c.execute(text("INSERT INTO users (username, name, major, handle) VALUES ('baru', 'B', '', 'x2')"))
