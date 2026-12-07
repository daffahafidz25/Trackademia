"""Google Drive & Calendar integration, against an in-memory fake of the Google APIs (httpx.MockTransport)."""

import itertools
import json
from datetime import UTC, datetime, timedelta
from urllib.parse import parse_qs, urlparse

import httpx
import pytest

from django.db import connection

from integrations.google import client as gclient
from integrations.models import GoogleAccount

DRIVE = "https://www.googleapis.com/auth/drive.file"
CAL = "https://www.googleapis.com/auth/calendar.app.created"
PDF = b"%PDF-1.4\n<</Type /Page>>\n%%EOF"


class FakeGoogle:
    def __init__(self):
        self.ids = itertools.count(1)
        self.folders: dict[str, dict] = {}
        self.files: dict[str, dict] = {}
        self.calendars: dict[str, dict] = {}
        self.events: dict[str, dict] = {}
        self.calls: list[str] = []
        self.revoked: list[str] = []
        self.refreshes = 0
        self.granted = f"openid email {DRIVE} {CAL}"
        self.quota = {"limit": str(15 * 1024**3), "usage": str(2 * 1024**3)}

    def handler(self, req: httpx.Request) -> httpx.Response:
        url, m = req.url, req.method
        path = url.path
        self.calls.append(f"{m} {url.host}{path}")
        if url.host == "oauth2.googleapis.com" and path == "/token":
            form = parse_qs(req.content.decode())
            if form["grant_type"] == ["refresh_token"]:
                self.refreshes += 1
                return httpx.Response(200, json={"access_token": f"at-refreshed-{self.refreshes}", "expires_in": 3600})
            assert form["code"] == ["good-code"]
            return httpx.Response(200, json={"access_token": "at-secret", "refresh_token": "rt-secret", "expires_in": 3600, "scope": self.granted})
        if url.host == "oauth2.googleapis.com" and path == "/revoke":
            self.revoked.append(url.params["token"])
            return httpx.Response(200)
        if url.host == "openidconnect.googleapis.com":
            return httpx.Response(200, json={"email": "daffa@gmail.com"})

        assert req.headers["Authorization"].startswith("Bearer at-")
        # ── Drive ──
        if path == "/drive/v3/about":
            return httpx.Response(200, json={"storageQuota": self.quota})
        if path == "/drive/v3/files" and m == "POST":
            body = json.loads(req.content)
            fid = f"folder-{next(self.ids)}"
            self.folders[fid] = {**body, "trashed": False}
            return httpx.Response(200, json={"id": fid})
        if path.startswith("/drive/v3/files/"):
            fid = path.rsplit("/", 1)[1]
            store = self.folders if fid in self.folders else self.files
            if fid not in store:
                return httpx.Response(404)
            if m == "GET":
                return httpx.Response(200, json={"id": fid, "trashed": store[fid].get("trashed", False)})
            if m == "PATCH":
                store[fid].update(json.loads(req.content or b"{}"))
                if "addParents" in url.params:
                    store[fid]["parents"] = [url.params["addParents"]]
                return httpx.Response(200, json={"id": fid})
        if path == "/upload/drive/v3/files":
            meta = json.loads(req.content.split(b"\r\n\r\n", 1)[1].split(b"\r\n", 1)[0])
            fid = f"file-{next(self.ids)}"
            self.files[fid] = {**meta, "bytes": req.content}
            return httpx.Response(200, json={"id": fid, "webViewLink": f"https://drive.google.com/file/d/{fid}/view"})
        # ── Calendar ──
        if path == "/calendar/v3/calendars" and m == "POST":
            cid = f"cal-{next(self.ids)}@group.calendar.google.com"
            self.calendars[cid] = json.loads(req.content)
            return httpx.Response(200, json={"id": cid})
        parts = path.split("/")  # ['', 'calendar', 'v3', 'calendars', cid, 'events', eid?]
        if len(parts) == 5 and parts[3] == "calendars":
            return httpx.Response(200 if parts[4] in self.calendars else 404, json={"id": parts[4]})
        if len(parts) >= 6 and parts[5] == "events":
            eid = parts[6] if len(parts) > 6 else None
            if m == "POST":
                eid = f"ev-{next(self.ids)}"
                self.events[eid] = {**json.loads(req.content), "id": eid, "status": "confirmed"}
                return httpx.Response(200, json=self.events[eid])
            if m == "GET":
                return httpx.Response(200, json={"items": list(self.events.values())})
            if eid not in self.events:
                return httpx.Response(404)
            if m == "PUT":
                self.events[eid] = {**json.loads(req.content), "id": eid, "status": "confirmed"}
                return httpx.Response(200, json=self.events[eid])
            if m == "DELETE":
                del self.events[eid]
                return httpx.Response(204)
        raise AssertionError(f"unexpected Google call: {m} {url}")


@pytest.fixture
def google(client, settings, monkeypatch):
    fake = FakeGoogle()
    settings.GOOGLE_CLIENT_ID = "test-client"
    settings.GOOGLE_CLIENT_SECRET = "test-secret"
    monkeypatch.setattr(gclient, "transport", httpx.MockTransport(fake.handler))
    return fake


def connect(client, service="all"):
    r = client.get("/api/google/connect", params={"service": service, "next": "/jadwal"}, follow_redirects=False)
    assert r.status_code == 302
    q = parse_qs(urlparse(r.headers["location"]).query)
    return client.get("/api/google/callback", params={"code": "good-code", "state": q["state"][0]}, follow_redirects=False), q


def test_not_configured(client):
    st = client.get("/api/google/status").json()
    assert st["configured"] is False and st["drive"]["connected"] is False
    assert client.get("/api/google/connect", follow_redirects=False).status_code == 503
    assert client.post("/api/google/drive/sync").status_code == 503


def test_connect_flow_bootstraps_drive_and_calendar(client, google):
    r, q = connect(client)
    assert q["access_type"] == ["offline"] and q["include_granted_scopes"] == ["true"]
    assert DRIVE in q["scope"][0] and CAL in q["scope"][0]
    assert r.status_code == 302 and r.headers["location"] == "http://localhost:3000/jadwal?google=terhubung&layanan=all"

    st = client.get("/api/google/status").json()
    assert st["email"] == "daffa@gmail.com" and st["drive"]["connected"] and st["calendar"]["connected"]
    assert st["drive"]["url"].startswith("https://drive.google.com/drive/folders/folder-")
    assert st["calendar"]["url"] and st["calendar"]["lastSync"]

    # only the root folder up front — no empty folders for matkul without files (demo rows have no bytes)
    assert sorted(f["name"] for f in google.folders.values()) == ["Academic Tracker"]
    # demo data: 12 of 14 jadwal are marked "sinkron ke Google Calendar"
    assert sum("trackademiaSessionId" in e["extendedProperties"]["private"] for e in google.events.values()) == 12
    assert sum("trackademiaTaskId" in e["extendedProperties"]["private"] for e in google.events.values()) == len(client.get("/api/tasks").json())
    ev = next(e for e in google.events.values() if e["summary"] == "Basis Data (Kuliah)")
    assert ev["start"] == {"dateTime": "2026-08-26T10:00:00", "timeZone": "Asia/Jakarta"}
    assert ev["recurrence"] == ["RRULE:FREQ=WEEKLY;UNTIL=20261213T165900Z"]
    assert ev["reminders"]["overrides"] == [{"method": "popup", "minutes": 15}] and ev["colorId"] == "2"
    assert all(s["gcalLinked"] == s["synced"] for s in client.get("/api/sessions").json())

    # tokens are encrypted at rest
    with connection.cursor() as cur:
        cur.execute("SELECT access_token_enc, refresh_token_enc FROM google_accounts")
        raw = " ".join(str(v) for row in cur.fetchall() for v in row)
    assert raw and "rt-secret" not in raw and "at-secret" not in raw
    assert gclient.decrypt(GoogleAccount.objects.get().refresh_token_enc) == "rt-secret"


def test_bad_state_and_user_cancel(client, google):
    r = client.get("/api/google/callback", params={"code": "x", "state": "forged"}, follow_redirects=False)
    assert "google=gagal" in r.headers["location"]
    st = client.get("/api/google/connect", params={"service": "drive"}, follow_redirects=False)
    state = parse_qs(urlparse(st.headers["location"]).query)["state"][0]
    r = client.get("/api/google/callback", params={"error": "access_denied", "state": state}, follow_redirects=False)
    assert r.headers["location"].endswith("/my-file?google=batal&layanan=drive")
    assert client.get("/api/google/status").json()["drive"]["connected"] is False


def test_upload_move_and_delete_mirror_drive(client, google):
    connect(client, "drive")
    up = client.post("/api/files", data={"subject": "basdat", "type": "Materi"}, files=[("files", ("Slide 9.pdf", PDF, "application/pdf"))]).json()[0]
    assert up["driveStatus"] == "synced" and up["driveLink"].startswith("https://drive.google.com/file/d/")
    drive_id = up["driveLink"].split("/d/")[1].split("/")[0]
    basdat_folder = next(k for k, v in google.folders.items() if v["name"] == "Basis Data")
    assert google.files[drive_id]["parents"] == [basdat_folder] and PDF in google.files[drive_id]["bytes"]

    client.patch(f"/api/files/{up['id']}", json={"subject": "kalkulus"})
    kalkulus_folder = next(k for k, v in google.folders.items() if v["name"] == "Kalkulus")
    assert google.files[drive_id]["parents"] == [kalkulus_folder]

    assert client.delete(f"/api/files/{up['id']}").status_code == 204
    assert google.files[drive_id]["trashed"] is True


def test_drive_folder_recreated_when_trashed(client, google):
    connect(client, "drive")
    root = next(k for k, v in google.folders.items() if v["name"] == "Academic Tracker")
    google.folders[root]["trashed"] = True
    r = client.post("/api/google/drive/sync").json()
    assert not r["rootUrl"].endswith(root) and r["folders"] == 0
    # a matkul folder appears only when a file is stored there
    client.post("/api/files", data={"subject": "ddp", "type": "Materi"}, files=[("files", ("a.pdf", PDF, "application/pdf"))])
    names = [f["name"] for f in google.folders.values() if not f["trashed"]]
    assert names.count("DDP") == 1 and "Basis Data" not in names
    assert client.post("/api/google/drive/sync").json()["folders"] == 1


def test_session_changes_mirror_calendar(client, google):
    connect(client, "calendar")
    before = len(google.events)
    s = client.post("/api/sessions", json={"subject": "ddp", "type": "Kuliah", "day": 5, "start": 480, "end": 580, "room": "R. 1", "reminder": 30}).json()
    assert s["gcalLinked"] and len(google.events) == before + 1
    ev = next(e for e in google.events.values() if e["extendedProperties"]["private"].get("trackademiaSessionId") == s["id"])
    assert ev["start"]["dateTime"] == "2026-08-29T08:00:00"

    client.patch(f"/api/sessions/{s['id']}", json={"start": 540, "end": 640})
    assert google.events[ev["id"]]["start"]["dateTime"] == "2026-08-29T09:00:00"

    off = client.patch(f"/api/sessions/{s['id']}", json={"synced": False}).json()
    assert off["gcalLinked"] is False and ev["id"] not in google.events

    on = client.patch(f"/api/sessions/{s['id']}", json={"synced": True}).json()
    assert on["gcalLinked"] and len(google.events) == before + 1
    assert client.delete(f"/api/sessions/{s['id']}").status_code == 204
    assert len(google.events) == before


def test_pull_applies_changes_made_in_google_calendar(client, google):
    connect(client, "calendar")
    sessions = {s["id"]: s for s in client.get("/api/sessions").json()}
    by_sid = {e["extendedProperties"]["private"]["trackademiaSessionId"]: e for e in google.events.values() if "trackademiaSessionId" in e["extendedProperties"]["private"]}
    moved_sid, gone_sid = list(by_sid)[:2]
    # user drags one class to Thursday 13:30–15:10 (sent back in UTC) and changes the room …
    by_sid[moved_sid]["start"] = {"dateTime": "2026-08-27T06:30:00Z"}
    by_sid[moved_sid]["end"] = {"dateTime": "2026-08-27T08:10:00Z"}
    by_sid[moved_sid]["location"] = "Gd. Baru · R. 3.1"
    # … and deletes another one
    del google.events[by_sid[gone_sid]["id"]]

    r = client.post("/api/google/calendar/sync").json()
    assert r["updated"] == 1 and r["unlinked"] == 1
    after = {s["id"]: s for s in client.get("/api/sessions").json()}
    assert (after[moved_sid]["day"], after[moved_sid]["start"], after[moved_sid]["end"], after[moved_sid]["room"]) == (3, 810, 910, "Gd. Baru · R. 3.1")
    assert after[gone_sid]["synced"] is False and after[gone_sid]["gcalLinked"] is False
    assert sessions[moved_sid]["day"] != 3 or sessions[moved_sid]["start"] != 810


def test_expired_token_is_refreshed(client, google):
    connect(client, "drive")
    GoogleAccount.objects.update(expires_at=datetime.now(UTC) - timedelta(minutes=5))

    assert client.post("/api/google/drive/sync").status_code == 200
    assert google.refreshes == 1
    assert gclient.decrypt(GoogleAccount.objects.get().access_token_enc) == "at-refreshed-1"


def test_disconnect_revokes_and_forgets(client, google):
    connect(client)
    assert client.post("/api/google/disconnect").status_code == 204
    assert google.revoked == ["rt-secret"]
    st = client.get("/api/google/status").json()
    assert st["email"] is None and not st["drive"]["connected"] and not st["calendar"]["connected"]
    assert not any(s["gcalLinked"] for s in client.get("/api/sessions").json())
    assert client.post("/api/google/calendar/sync").status_code == 409


def test_deadline_create_move_update_delete(client, google):
    connect(client, "calendar")
    payload = {"title": "Tes deadline dua arah", "subject": "basdat", "deadline": "2026-12-06T12:00:00+07:00"}
    r = client.post("/api/tasks", json=payload)
    assert r.status_code == 201
    tid = r.json()["id"]
    ev = next(e for e in google.events.values() if e["extendedProperties"]["private"].get("trackademiaTaskId") == tid)
    assert ev["end"]["dateTime"] == "2026-12-06T05:00:00+00:00"
    ev["end"] = {"dateTime": "2026-12-07T13:30:00+07:00"}
    assert client.post("/api/google/calendar/pull").json()["taskUpdated"] == 1
    t = next(t for t in client.get("/api/tasks").json() if t["id"] == tid)
    assert datetime.fromisoformat(t["deadline"]) == datetime.fromisoformat("2026-12-07T13:30:00+07:00")
    payload["deadline"] = "2026-12-08T09:00:00+07:00"
    assert client.put(f"/api/tasks/{tid}", json=payload).status_code == 200
    assert google.events[ev["id"]]["end"]["dateTime"] == "2026-12-08T02:00:00+00:00"
    assert client.delete(f"/api/tasks/{tid}").status_code == 204
    assert ev["id"] not in google.events


def test_event_without_matkul_goes_to_calendar(client, google):
    connect(client, "calendar")
    e = client.post("/api/sessions", json={"title": "Rapat BEM", "tone": "violet", "date": "2030-01-08", "day": 1, "start": 1140, "end": 1200, "room": "Sekre", "reminder": 10}).json()
    ev = next(x for x in google.events.values() if x["extendedProperties"]["private"].get("trackademiaSessionId") == e["id"])
    assert ev["summary"] == "Rapat BEM" and ev["colorId"] == "3" and ev["location"] == "Sekre"
    # once, on its date — no weekly recurrence
    assert ev["start"]["dateTime"] == "2030-01-08T19:00:00" and ev["recurrence"] == []
    client.patch(f"/api/sessions/{e['id']}", json={"title": "Rapat Besar BEM"})
    assert google.events[ev["id"]]["summary"] == "Rapat Besar BEM"


def test_semester_dates_move_the_recurring_events(client, google):
    connect(client, "calendar")
    e = client.post("/api/sessions", json={"subject": "kalkulus", "type": "Kuliah", "day": 6, "start": 540, "end": 600, "room": "Rumah", "reminder": 0}).json()
    ev = next(x for x in google.events.values() if x["extendedProperties"]["private"].get("trackademiaSessionId") == e["id"])
    client.put("/api/profile/semester", json={"start": "2027-02-03", "end": "2027-06-04"})
    ev = google.events[ev["id"]]
    assert ev["start"]["dateTime"] == "2027-02-07T09:00:00"  # first Sunday on/after the start
    assert ev["recurrence"] == ["RRULE:FREQ=WEEKLY;UNTIL=20270604T165900Z"]


def test_drive_summary_for_the_sidebar(client, google):
    assert client.get("/api/google/drive/summary").json() == {"connected": False, "files": 0, "sizeKb": 0, "pending": 0, "lastSync": None, "nearFull": False, "freeMb": None}
    connect(client, "drive")
    client.post("/api/files", data={"subject": "basdat", "type": "Materi"}, files=[("files", ("Slide 9.pdf", PDF, "application/pdf"))])
    s = client.get("/api/google/drive/summary").json()
    assert s["connected"] and s["files"] == 1 and s["sizeKb"] >= 0 and s["pending"] >= 1  # demo rows were never copied
    assert s["nearFull"] is False and s["freeMb"] == 13 * 1024

    google.quota = {"limit": str(15 * 1024**3), "usage": str(15 * 1024**3 - 100 * 1024**2)}
    assert client.get("/api/google/drive/summary").json()["nearFull"] is True
    google.quota = {"usage": "123"}  # Workspace without a limit
    assert client.get("/api/google/drive/summary").json()["nearFull"] is False
