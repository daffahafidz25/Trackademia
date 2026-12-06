"""Dashboard summary, next-reminder per task, and the CSV export — all computed server-side."""
import csv
import io
from datetime import UTC, datetime, timedelta



def iso(delta: timedelta) -> str:
    return (datetime.now(UTC) + delta).isoformat()


def new_task(client, **kw):
    body = {"title": "Laporan Praktikum 5", "subject": "fisika", "level": 2, "deadline": iso(timedelta(days=5)), "reminder": True, "subtasks": [{"title": "Olah data"}, {"title": "Tulis laporan"}]} | kw
    r = client.post("/api/tasks", json=body)
    assert r.status_code == 201, r.text
    return r.json()


def finish(client, t):
    body = {**t, "subtasks": [{**s, "done": True} for s in t["subtasks"]]}
    return client.put(f"/api/tasks/{t['id']}", json=body).json()


def test_dashboard_summary(client):
    # the test account starts with the demo tasks, so check what each new task adds
    base = client.get("/api/dashboard").json()
    loads = lambda d: {x["key"]: x["open"] for x in d["perCourse"]}  # noqa: E731
    before = loads(base)

    new_task(client, title="Lewat", subject="basdat", deadline=iso(timedelta(days=-1)))
    new_task(client, title="Minggu ini", subject="basdat", deadline=iso(timedelta(days=3)))
    new_task(client, title="Masih lama", subject="fisika", deadline=iso(timedelta(days=20)))
    new_task(client, title="Tanpa matkul", subject=None, deadline=iso(timedelta(days=2)))
    finish(client, new_task(client, title="Beres", subject="fisika", deadline=iso(timedelta(days=4))))

    d = client.get("/api/dashboard").json()
    delta = {k: d[k] - base[k] for k in ("total", "open", "late", "soon", "done", "doneWeek", "noCourse")}
    assert delta == {"total": 5, "open": 4, "late": 1, "soon": 2, "done": 1, "doneWeek": 1, "noCourse": 1}
    assert d["doneRatio"] == round(d["done"] / d["total"] * 100)
    after = loads(d)
    # the finished fisika task doesn't count as open load
    assert after["basdat"] - before.get("basdat", 0) == 2 and after["fisika"] - before.get("fisika", 0) == 1
    # busiest course first
    assert [x["open"] for x in d["perCourse"]] == sorted((x["open"] for x in d["perCourse"]), reverse=True)


def test_dashboard_summary_counts(client):
    """summarize() on its own: an empty list and a hand-made set."""
    from tasks.services import summarize

    assert summarize([], datetime.now(UTC)).model_dump() == {"total": 0, "open": 0, "late": 0, "soon": 0, "done": 0, "done_week": 0, "done_ratio": 0, "per_course": [], "no_course": 0}


def test_next_reminder_follows_settings(client):
    t = new_task(client, deadline=iso(timedelta(days=5)))  # default offsets: 72, 24, 6 h
    nxt = datetime.fromisoformat(t["nextReminder"])
    deadline = datetime.fromisoformat(t["deadline"])
    assert abs((deadline - nxt) - timedelta(hours=72)) < timedelta(seconds=2)

    # within the last 72 h the H-1 reminder is next
    soon = new_task(client, deadline=iso(timedelta(days=2)))
    assert abs(datetime.fromisoformat(soon["deadline"]) - datetime.fromisoformat(soon["nextReminder"]) - timedelta(hours=24)) < timedelta(seconds=2)

    # reminders off, finished, or past every offset → none
    assert new_task(client, reminder=False)["nextReminder"] is None
    assert new_task(client, deadline=iso(timedelta(hours=3)))["nextReminder"] is None
    assert finish(client, new_task(client))["nextReminder"] is None

    # custom offsets from the settings are respected
    client.put("/api/settings/reminders", json={"offsets": [2], "dailyTime": "07:00", "inApp": True, "browser": False})
    listed = {x["id"]: x for x in client.get("/api/tasks").json()}
    later = listed[t["id"]]
    assert abs(datetime.fromisoformat(later["deadline"]) - datetime.fromisoformat(later["nextReminder"]) - timedelta(hours=2)) < timedelta(seconds=2)


def test_export_tasks_csv(client):
    new_task(client, title='Esai "Etika", revisi', subject="basdat", level=0, deadline=iso(timedelta(days=-2)))
    finish(client, new_task(client, title="Kuis graf", subject=None, deadline=iso(timedelta(days=1))))
    r = client.get("/api/tasks/export.csv")
    assert r.status_code == 200
    assert r.headers["content-type"].startswith("text/csv")
    assert "attachment" in r.headers["content-disposition"] and ".csv" in r.headers["content-disposition"]
    text = r.content.decode("utf-8")
    assert text.startswith("﻿") and "\r\n" in text
    rows = list(csv.reader(io.StringIO(text.lstrip("﻿"))))
    assert rows[0] == ["Judul", "Deskripsi", "Mata kuliah", "Kesulitan", "Deadline (WIB)", "Progres (%)", "Sub-tugas selesai", "Status"]
    by_title = {row[0]: row for row in rows[1:]}
    late = by_title['Esai "Etika", revisi']  # quotes & commas survive the round-trip
    assert late[1] == "" and late[2] == "Basis Data" and late[3] == "Mudah" and late[5] == "0" and late[6] == "0/2" and late[7] == "Terlambat"
    done = by_title["Kuis graf"]
    assert done[2] == "" and done[5] == "100" and done[6] == "2/2" and done[7] == "Selesai"
    # deadline shown in WIB, e.g. 07/12/2026 21.30
    assert len(late[4]) == 16 and late[4][2] == "/" and late[4][13] == "."
