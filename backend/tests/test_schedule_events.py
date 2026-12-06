"""“Bukan jadwal kuliah”: weekly slots without a matkul (rapat organisasi, les, …) with their own name + color."""

from django.core.management import call_command

# a kegiatan happens once, on its date (Selasa 8 Jan 2030); `day` follows the date
EVENT = {"title": "  Rapat   BEM ", "tone": "violet", "date": "2030-01-08", "day": 1, "start": 600, "end": 690, "room": "Sekre BEM", "reminder": 15}
CLASS = {"subject": "kalkulus", "type": "Kuliah", "day": 5, "start": 480, "end": 580, "room": "R. 1"}


def test_create_event_without_matkul(client):
    r = client.post("/api/sessions", json=EVENT)
    assert r.status_code == 201, r.text
    e = r.json()
    assert (e["subject"], e["title"], e["tone"], e["type"]) == (None, "Rapat BEM", "violet", "Kegiatan")
    # a class still looks exactly like before
    c = client.post("/api/sessions", json=CLASS).json()
    assert (c["subject"], c["title"], c["tone"], c["type"]) == ("kalkulus", None, None, "Kuliah")


def test_event_validation(client):
    assert client.post("/api/sessions", json={**EVENT, "title": "   "}).status_code == 422  # neither matkul nor name
    assert client.post("/api/sessions", json={**EVENT, "title": "x" * 61}).status_code == 422
    assert client.post("/api/sessions", json={**EVENT, "tone": "pink"}).status_code == 422
    # color is optional, jenis pertemuan is ignored for a kegiatan
    e = client.post("/api/sessions", json={**EVENT, "tone": None, "type": "Tidak Ada"}).json()
    assert e["tone"] == "cobalt" and e["type"] == "Kegiatan"
    # a matkul wins over a stray title
    c = client.post("/api/sessions", json={**CLASS, "title": "abaikan", "tone": "rose"}).json()
    assert c["title"] is None and c["tone"] is None


def test_switch_between_class_and_event(client):
    e = client.post("/api/sessions", json=EVENT).json()
    c = client.put(f"/api/sessions/{e['id']}", json={**EVENT, **CLASS}).json()
    assert c["subject"] == "kalkulus" and c["title"] is None and c["type"] == "Kuliah"
    back = client.put(f"/api/sessions/{e['id']}", json={**CLASS, "subject": None, "title": "Les Bahasa", "tone": "amber", "date": "2030-01-12"}).json()
    assert (back["subject"], back["title"], back["tone"], back["type"]) == (None, "Les Bahasa", "amber", "Kegiatan")
    # PATCH edits a kegiatan's name/color, but never flips the kind
    assert client.patch(f"/api/sessions/{e['id']}", json={"title": "Les Inggris", "tone": "teal"}).json()["title"] == "Les Inggris"
    assert client.patch(f"/api/sessions/{e['id']}", json={"subject": "kalkulus"}).status_code == 422
    cls = client.post("/api/sessions", json=CLASS).json()
    assert client.patch(f"/api/sessions/{cls['id']}", json={"title": "x"}).status_code == 422
    assert client.patch(f"/api/sessions/{cls['id']}", json={"subject": ""}).status_code == 422


def test_stats_keep_kuliah_numbers_clean(client):
    before = client.get("/api/sessions/stats").json()
    client.post("/api/sessions", json={**EVENT, "day": 5, "start": 420, "end": 1000})
    after = client.get("/api/sessions/stats").json()
    for k in ("sks", "count", "kuliah", "other", "minutesPerDay", "hours", "courses"):
        assert after[k] == before[k], k
    assert after["events"] == before["events"] + 1
    assert after["synced"] == before["synced"] + 1


def test_event_clashes_with_a_class(client):
    # Basis Data Kuliah: Rabu 10.00–11.40 in the demo timetable
    e = client.post("/api/sessions", json={**EVENT, "date": "2030-01-09", "start": 630, "end": 700}).json()  # a Rabu
    assert any(e["id"] in (p["a"], p["b"]) for p in client.get("/api/sessions/conflicts").json())


def test_event_in_ics_export(client):
    client.post("/api/sessions", json={**EVENT, "note": "Bahas proker"})
    text = client.get("/api/sessions/export.ics").text
    assert "SUMMARY:Rapat BEM\r\n" in text and "LOCATION:Sekre BEM" in text and "DESCRIPTION:Bahas proker" in text


def test_matkul_lists_and_course_usage_ignore_events(client):
    client.post("/api/sessions", json=EVENT)
    # adding a kegiatan creates no matkul anywhere (My File, Tugas)
    assert len(client.get("/api/courses").json()) == 8
    # deleting a custom matkul still works when only kegiatan exist
    client.post("/api/courses", json={"name": "Kosong", "tone": "sky", "key": "c-kosong"})
    assert client.delete("/api/courses/c-kosong").status_code == 204


def test_admin_lists_events(client):
    from django.test import Client

    from accounts.models import User

    client.post("/api/sessions", json=EVENT)
    admin = User.objects.create_superuser("admin.ui", "Admin", password="x-rahasia-1")
    c = Client()
    c.force_login(admin)
    html = c.get("/admin/schedule/classsession/").content.decode()
    assert "Rapat BEM" in html
    assert c.get("/admin/schedule/classsession/", {"q": "rapat"}).status_code == 200
    call_command("check")


def test_event_happens_once_on_its_date(client):
    assert client.post("/api/sessions", json={**EVENT, "date": None}).json()["date"] is None  # no date = berulang tiap minggu
    e = client.post("/api/sessions", json={**EVENT, "date": "2030-01-13", "day": 0}).json()
    assert (e["date"], e["day"]) == ("2030-01-13", 6)  # Minggu — the date wins over a stray day
    # moving it to another date moves its weekday; a kuliah has no date
    moved = client.patch(f"/api/sessions/{e['id']}", json={"date": "2030-01-15"}).json()
    assert (moved["date"], moved["day"]) == ("2030-01-15", 1)
    assert client.patch(f"/api/sessions/{e['id']}", json={"day": 3}).status_code == 422
    c = client.post("/api/sessions", json={**CLASS, "date": "2030-01-08"}).json()
    assert c["date"] is None
    assert client.patch(f"/api/sessions/{c['id']}", json={"date": "2030-01-08"}).status_code == 422


def test_event_is_not_repeated_in_ics(client):
    client.post("/api/sessions", json=EVENT)
    vevent = next(b for b in client.get("/api/sessions/export.ics").text.split("BEGIN:VEVENT") if "SUMMARY:Rapat BEM" in b)
    assert "DTSTART;TZID=Asia/Jakarta:20300108T100000" in vevent and "RRULE" not in vevent


def test_past_events_and_other_dates_dont_count(client):
    before = client.get("/api/sessions/stats").json()
    client.post("/api/sessions", json={**EVENT, "date": "2020-01-07"})  # already over
    assert client.get("/api/sessions/stats").json()["events"] == before["events"]
    # two kegiatan on the same weekday but different dates never clash
    a = client.post("/api/sessions", json=EVENT).json()
    b = client.post("/api/sessions", json={**EVENT, "date": "2030-01-15"}).json()
    pairs = {frozenset((p["a"], p["b"])) for p in client.get("/api/sessions/conflicts").json()}
    assert frozenset((a["id"], b["id"])) not in pairs


def test_weekly_event_without_date(client):
    """Kegiatan berulang tiap minggu: no date, repeats on its day like a kuliah."""
    weekly = {k: v for k, v in EVENT.items() if k != "date"} | {"day": 3}
    r = client.post("/api/sessions", json=weekly).json()
    assert r["date"] is None and r["day"] == 3
    vevent = next(b for b in client.get("/api/sessions/export.ics").text.split("BEGIN:VEVENT") if "SUMMARY:Rapat BEM" in b)
    assert "RRULE:FREQ=WEEKLY" in vevent
    # the day of a weekly kegiatan can be changed directly
    assert client.patch(f"/api/sessions/{r['id']}", json={"day": 4}).json()["day"] == 4


def test_switch_event_between_once_and_weekly(client):
    once = client.post("/api/sessions", json=EVENT).json()
    assert client.patch(f"/api/sessions/{once['id']}", json={"day": 2}).status_code == 422  # dated: change the date
    weekly = client.patch(f"/api/sessions/{once['id']}", json={"date": None}).json()
    assert weekly["date"] is None and weekly["day"] == 1
    again = client.patch(f"/api/sessions/{once['id']}", json={"date": "2030-01-11"}).json()
    assert again["date"] == "2030-01-11" and again["day"] == 4
