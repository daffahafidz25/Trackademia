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


def test_wrapped_ranking_local_time_and_semester_edges(client):
    from app.db import get_db
    from app.models import Course, FileItem, FocusSession, User

    client.get("/api/me")
    period_start = datetime.combine(settings.semester_start, datetime.min.time(), timezone(timedelta(hours=7)))
    start = period_start.astimezone(UTC)
    end = start + timedelta(weeks=settings.semester_weeks)
    gen = client.app.dependency_overrides[get_db]()
    db = next(gen)
    try:
        owner = db.query(User).one()
        other = User(username="wrapped-other", name="Other")
        db.add(other)
        db.flush()
        courses = db.query(Course).filter_by(user_id=owner.id).order_by(Course.name).limit(2).all()
        for t in db.query(Task).all():
            t.done_at, t.deadline = None, end
        for f in db.query(FileItem).all():
            f.created_at = end
        db.flush()

        def task(course, due, done, user=owner):
            db.add(Task(id=str(uuid4()), user_id=user.id, course_id=course.id if course else None,
                        title="Wrapped", deadline=due, done_at=done))

        task(courses[0], start, start)
        task(courses[0], start + timedelta(hours=2), None)
        task(courses[1], start + timedelta(hours=1), end)
        task(None, end, start + timedelta(days=1))
        task(None, start, start, other)
        db.add(FocusSession(user_id=owner.id, session_key=str(uuid4()), ended_at=start, duration_seconds=90))
        db.add(FocusSession(user_id=owner.id, session_key=str(uuid4()), ended_at=end, duration_seconds=600))
        db.add(FocusSession(user_id=other.id, session_key=str(uuid4()), ended_at=start, duration_seconds=600))
        for uid, when, source in [(owner.id, start, "tugas"), (owner.id, end, "upload"), (other.id, start, "upload")]:
            db.add(FileItem(id=str(uuid4()), course_id=courses[0].id, user_id=uid, doc_type="Materi",
                            name="A.pdf", ext="pdf", size_kb=1, semester="Test", source_kind=source, created_at=when))
        db.commit()
        report = client.get("/api/wrapped").json()
        assert report["completed"] == report["onTimeCount"] == 2
        assert report["onTimeRate"] == 100
        assert report["courseRanking"] == [
            {"key": courses[0].key, "course": courses[0].name, "tasks": 2},
            {"key": courses[1].key, "course": courses[1].name, "tasks": 1},
        ]
        assert report["weekdayCounts"][period_start.weekday()] == 1
        assert sum(report["weekdayCounts"]) == 2
        assert report["peakHour"] == 0 and report["peakHourCount"] == 2
        assert report["files"] == report["taskFiles"] == 1
        assert report["focusSessions"] == 1 and report["focusMinutes"] == 1.5
        db.query(Task).update({Task.done_at: None})
        db.commit()
        empty = client.get("/api/wrapped").json()
        assert empty["onTimeRate"] is None and empty["averageLeadMinutes"] is None
        assert empty["peakHour"] is None and empty["productiveDay"] is None
    finally:
        gen.close()
