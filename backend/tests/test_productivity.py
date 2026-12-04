from datetime import UTC, datetime, timedelta, timezone
from uuid import uuid4

from app.config import settings
from app.models import Task


def test_record_focus_idempotent_and_task_history(client):
    t = client.post("/api/tasks", json={"title": "Belajar", "subject": "basdat", "deadline": datetime.now(UTC).isoformat()}).json()
    payload = {"sessionKey": str(uuid4()), "taskId": t["id"], "durationSeconds": 1500, "endedAt": datetime.now(UTC).isoformat()}
    first = client.post("/api/focus/sessions", json=payload)
    assert first.status_code == 201
    row = first.json()
    assert row["min"] == 25 and row["taskId"] == t["id"] and row["course"] == "Basis Data"
    assert client.post("/api/focus/sessions", json=payload).json() == row
    assert client.get("/api/focus/sessions").json() == [row]
    assert client.post("/api/focus/sessions", json={**payload, "sessionKey": str(uuid4()), "taskId": "missing"}).status_code == 404
    assert client.post("/api/focus/sessions", json={**payload, "durationSeconds": -1}).status_code == 422


def test_wrapped_aggregation(client):
    wib = timezone(timedelta(hours=7))
    start = datetime.now(wib).date() - timedelta(days=7)
    old = settings.semester_start
    object.__setattr__(settings, "semester_start", start)
    try:
        client.get("/api/tasks")
        gen = next(iter(client.app.dependency_overrides.values()))()
        db = next(gen)
        # Move seeded task completions/deadlines out of the test period.
        for t in db.query(Task).all():
            t.done_at = None
            t.deadline = datetime.now(UTC) - timedelta(days=90)
        db.commit()
        gen.close()
        now = datetime.now(UTC)
        t = client.post("/api/tasks", json={"title": "Tepat waktu", "subject": "basdat", "deadline": (now + timedelta(hours=2)).isoformat(), "subtasks": [{"title":"Selesai", "done":True}]}).json()
        client.post("/api/tasks", json={"title": "Terlambat", "subject": "basdat", "deadline": (now - timedelta(hours=1)).isoformat(), "subtasks": [{"title":"Selesai", "done":True}]})
        r = client.post("/api/focus/sessions", json={"sessionKey": str(uuid4()), "taskId": t["id"], "endedAt": now.isoformat(), "durationSeconds": 1800})
        assert r.status_code == 201
        w = client.get("/api/wrapped").json()
        assert w["completed"] == 2
        assert w["onTimeRate"] == 50 and w["averageLeadHours"] == 0.5
        assert w["topCourse"] == "Basis Data" and w["focusMinutes"] == 30
        assert w["focusByCourse"] == [{"course":"Basis Data", "minutes":30}]
    finally:
        object.__setattr__(settings, "semester_start", old)
