"""Masa perkuliahan per user (Pengaturan → Akademik) + jadwal di hari Minggu."""

from datetime import date

from django.conf import settings

SUNDAY = {"subject": "kalkulus", "type": "Tutorial", "day": 6, "start": 540, "end": 600, "room": "Rumah"}  # a Sunday kuliah


def test_default_dates_come_from_env(client):
    me = client.get("/api/auth/me").json()
    assert me["semesterStart"] == settings.SEMESTER_START.isoformat() and me["semesterCustom"] is False
    assert (date.fromisoformat(me["semesterEnd"]) - settings.SEMESTER_START).days == settings.SEMESTER_WEEKS * 7 - 1


def test_save_and_reset_semester_dates(client):
    r = client.put("/api/profile/semester", json={"start": "2027-02-01", "end": "2027-06-04"})
    assert r.status_code == 200, r.text
    assert (r.json()["semesterStart"], r.json()["semesterEnd"], r.json()["semesterCustom"]) == ("2027-02-01", "2027-06-04", True)
    assert client.get("/api/auth/me").json()["semesterStart"] == "2027-02-01"
    back = client.put("/api/profile/semester", json={"start": None, "end": None}).json()
    assert back["semesterCustom"] is False and back["semesterStart"] == settings.SEMESTER_START.isoformat()


def test_semester_validation(client):
    put = lambda body: client.put("/api/profile/semester", json=body).status_code  # noqa: E731
    assert put({"start": "2027-02-01", "end": None}) == 422  # only one side
    assert put({"start": "2027-02-01", "end": "2027-01-31"}) == 422  # ends before it starts
    assert put({"start": "2027-02-01", "end": "2027-02-03"}) == 422  # shorter than a week
    assert put({"start": "2027-02-01", "end": "2028-03-01"}) == 422  # longer than a year


def test_sunday_slot_and_ics_follow_the_dates(client):
    assert client.post("/api/sessions", json=SUNDAY).status_code == 201
    # a semester starting on a Wednesday: the Sunday slot first meets on Sun 7 Feb, recurring until 4 Jun
    client.put("/api/profile/semester", json={"start": "2027-02-03", "end": "2027-06-04"})
    ics = client.get("/api/sessions/export.ics").text
    assert "DTSTART;TZID=Asia/Jakarta:20270207T090000" in ics
    assert "UNTIL=20270604T165900Z" in ics  # 23.59 WIB
    st = client.get("/api/sessions/stats").json()
    assert len(st["minutesPerDay"]) == 7
