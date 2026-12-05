"""Stat cards of Jadwal Kuliah and My File, computed server-side."""
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace as NS

from app.routers.files import file_stats
from app.routers.schedule import schedule_stats


def course(key, sks=3):
    return NS(key=key, sks=sks)


def session(key, day, start, end, type="Kuliah", synced=True, linked=False, sks=3):
    return NS(course=course(key, sks), day=day, start=start, end=end, type=type, synced=synced, gcal_event_id="ev" if linked else None)


def test_schedule_stats_numbers():
    items = [
        session("basdat", 0, 8 * 60, 10 * 60, sks=4),
        session("basdat", 2, 8 * 60, 10 * 60, type="Praktikum", sks=4, synced=False),
        session("kalkulus", 0, 9 * 60, 11 * 60, linked=True),  # overlaps basdat on Senin
        session("fisika", 4, 13 * 60, 14 * 60 + 40, sks=None),  # unknown SKS counts as 0
    ]
    st = schedule_stats(items)
    assert [(c.key, c.sks) for c in st.courses] == [("basdat", 4), ("kalkulus", 3), ("fisika", 0)]
    assert st.sks == 7
    assert (st.count, st.kuliah, st.other) == (4, 3, 1)
    assert st.minutes_per_day == [240, 0, 120, 0, 100, 0]
    assert st.hours == 460 / 60 and st.busiest == 0
    assert (st.synced, st.linked, st.clash_pairs) == (3, 1, 1)


def test_schedule_stats_empty():
    st = schedule_stats([])
    assert st.count == 0 and st.sks == 0 and st.courses == [] and st.minutes_per_day == [0] * 6 and st.busiest == 0 and st.clash_pairs == 0


def test_schedule_stats_endpoint_matches_list(client):
    before = client.get("/api/sessions/stats").json()
    body = {"subject": "basdat", "type": "Praktikum", "day": 5, "start": 7 * 60, "end": 8 * 60 + 30, "room": "Lab 1", "reminder": 15, "synced": False}
    assert client.post("/api/sessions", json=body).status_code == 201
    after = client.get("/api/sessions/stats").json()
    assert after["count"] == before["count"] + 1 and after["other"] == before["other"] + 1
    assert after["minutesPerDay"][5] == before["minutesPerDay"][5] + 90
    assert after["synced"] == before["synced"]
    # the clash count is the same as the /conflicts endpoint
    assert after["clashPairs"] == len(client.get("/api/sessions/conflicts").json())


def file(key, size_kb, created, kind="upload"):
    return NS(course=NS(key=key), size_kb=size_kb, created_at=created, source_kind=kind)


def test_file_stats_week_and_totals():
    now = datetime(2026, 12, 9, 5, 0, tzinfo=UTC)  # Rabu 12.00 WIB
    monday_wib = datetime(2026, 12, 6, 17, 0, tzinfo=UTC)  # Senin 7 Des 00.00 WIB
    files = [
        file("basdat", 1000, monday_wib),  # Senin
        file("basdat", 500, monday_wib - timedelta(minutes=1), kind="tugas"),  # Minggu lalu
        file("kalkulus", 250, now, kind="tugas"),  # Rabu
        file("kalkulus", 250, now - timedelta(hours=1)),  # Rabu
    ]
    courses = [NS(key="kalkulus"), NS(key="basdat"), NS(key="fisika")]
    st = file_stats(files, courses, now)
    assert st.total == 4 and st.size_kb == 2000 and st.from_task == 2
    assert [(c.key, c.count) for c in st.per_course] == [("kalkulus", 2), ("basdat", 2)]  # catalogue order, empty ones left out
    assert st.added_per_day == [1, 0, 2, 0, 0, 0, 0] and st.added_week == 3


def test_file_stats_endpoint(client):
    st = client.get("/api/files/stats").json()
    files = client.get("/api/files").json()
    assert st["total"] == len(files)
    assert st["sizeKb"] == sum(f["sizeKb"] for f in files)
    assert st["fromTask"] == sum(1 for f in files if f["source"]["kind"] == "tugas")
    assert sum(c["count"] for c in st["perCourse"]) == len(files)
    assert len(st["addedPerDay"]) == 7 and st["addedWeek"] == sum(st["addedPerDay"])
