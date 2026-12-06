from datetime import UTC, datetime, timedelta, timezone
from uuid import uuid4

import pytest

from accounts.models import User
from catalog.models import Course
from focus import wrapped as productivity
from focus.models import FocusSession
from myfile.models import FileItem
from tasks.models import Task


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


def test_clear_focus_history(client):
    payload = {"sessionKey": str(uuid4()), "durationSeconds": 1500, "endedAt": datetime.now(UTC).isoformat()}
    assert client.post("/api/focus/sessions", json=payload).status_code == 201
    assert client.delete("/api/focus/sessions").status_code == 204
    assert client.get("/api/focus/sessions").json() == []
    # idempotent on an empty history
    assert client.delete("/api/focus/sessions").status_code == 204


@pytest.fixture
def december(monkeypatch):
    monkeypatch.setattr(productivity, "wrapped_now", lambda: datetime(2026, 12, 5, tzinfo=UTC))


def test_wrapped_aggregation(client, december):
    client.get("/api/tasks")
    owner = User.objects.get()
    course = Course.objects.get(user=owner, key="basdat")
    outside = datetime(2026, 7, 20, tzinfo=UTC)
    Task.objects.update(done_at=None, deadline=outside)
    done = datetime(2026, 12, 2, 10, tzinfo=UTC)
    for hours in (2, -1):
        Task.objects.create(id=str(uuid4()), user=owner, course=course, title="Selesai", deadline=done + timedelta(hours=hours), done_at=done)
    FocusSession.objects.create(user=owner, session_key=str(uuid4()), course_name=course.name, ended_at=done, duration_seconds=1800)
    w = client.get("/api/wrapped").json()
    assert w["completed"] == 2
    assert w["onTimeRate"] == 50 and w["averageLeadHours"] == 0.5
    assert w["topCourse"] == "Basis Data" and w["focusMinutes"] == 30
    assert w["focusByCourse"] == [{"course": "Basis Data", "minutes": 30}]


@pytest.mark.parametrize(("view", "start_local", "end_local", "term"), [
    ("2026-07-15", "2026-02-01", "2026-07-01", "Genap"),
    ("2027-01-15", "2026-08-01", "2027-01-01", "Ganjil"),
])
def test_wrapped_ranking_local_time_and_semester_edges(client, monkeypatch, view, start_local, end_local, term):
    monkeypatch.setattr(productivity, "wrapped_now", lambda: datetime.fromisoformat(view).replace(tzinfo=UTC))
    client.get("/api/me")
    wib = timezone(timedelta(hours=7))
    period_start = datetime.fromisoformat(start_local).replace(tzinfo=wib)
    start = period_start.astimezone(UTC)
    end = datetime.fromisoformat(end_local).replace(tzinfo=wib).astimezone(UTC)
    owner = User.objects.get()
    other = User.objects.create_user("wrapped-other", "Other")
    courses = list(Course.objects.filter(user=owner).order_by("name")[:2])
    Task.objects.update(done_at=None, deadline=end)
    FileItem.objects.update(created_at=end)

    def task(course, due, done, user=owner):
        Task.objects.create(id=str(uuid4()), user=user, course=course, title="Wrapped", deadline=due, done_at=done)

    task(courses[0], start - timedelta(microseconds=1), start - timedelta(microseconds=1))
    task(courses[0], start, start)
    task(courses[0], start + timedelta(hours=2), None)
    task(courses[1], start + timedelta(hours=1), end)
    task(None, end, start + timedelta(days=1))
    task(None, start, start, other)
    FocusSession.objects.create(user=owner, session_key=str(uuid4()), ended_at=start, duration_seconds=90)
    FocusSession.objects.create(user=owner, session_key=str(uuid4()), ended_at=end, duration_seconds=600)
    FocusSession.objects.create(user=other, session_key=str(uuid4()), ended_at=start, duration_seconds=600)
    for user, when, source in [(owner, start, "tugas"), (owner, end, "upload"), (other, start, "upload")]:
        FileItem.objects.create(id=str(uuid4()), course=courses[0], user=user, doc_type="Materi", name="A.pdf", ext="pdf", size_kb=1, semester="Test", source_kind=source, created_at=when)
    report = client.get("/api/wrapped").json()
    assert (report["term"], report["start"], report["end"], report["ended"]) == (term, start_local, end_local, True)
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
    Task.objects.update(done_at=None)
    empty = client.get("/api/wrapped").json()
    assert empty["onTimeRate"] is None and empty["averageLeadMinutes"] is None
    assert empty["peakHour"] is None and empty["productiveDay"] is None


@pytest.mark.parametrize(("instant", "term", "available", "ended", "opens", "closes", "change"), [
    ("2026-01-31T16:59:59", "Ganjil", True, True, "2025-12-01", "2026-02-01", "2026-02-01"),
    ("2026-01-31T17:00:00", "Genap", False, None, "2026-06-01", "2026-08-01", "2026-06-01"),
    ("2026-05-31T16:59:59", "Genap", False, None, "2026-06-01", "2026-08-01", "2026-06-01"),
    ("2026-05-31T17:00:00", "Genap", True, False, "2026-06-01", "2026-08-01", "2026-07-01"),
    ("2026-06-30T17:00:00", "Genap", True, True, "2026-06-01", "2026-08-01", "2026-08-01"),
    ("2026-07-31T16:59:59", "Genap", True, True, "2026-06-01", "2026-08-01", "2026-08-01"),
    ("2026-07-31T17:00:00", "Ganjil", False, None, "2026-12-01", "2027-02-01", "2026-12-01"),
    ("2026-11-30T16:59:59", "Ganjil", False, None, "2026-12-01", "2027-02-01", "2026-12-01"),
    ("2026-11-30T17:00:00", "Ganjil", True, False, "2026-12-01", "2027-02-01", "2027-01-01"),
    ("2026-12-31T17:00:00", "Ganjil", True, True, "2026-12-01", "2027-02-01", "2027-02-01"),
])
def test_wrapped_window(client, monkeypatch, instant, term, available, ended, opens, closes, change):
    monkeypatch.setattr(productivity, "wrapped_now", lambda: datetime.fromisoformat(instant).replace(tzinfo=UTC))
    status = client.get("/api/wrapped/availability").json()
    assert status["available"] is available and status["term"] == term
    midnight = "T00:00:00+07:00"
    assert status["opensAt"] == opens + midnight
    assert status["closesAt"] == closes + midnight
    assert status["changesAt"] == change + midnight
    result = client.get("/api/wrapped")
    assert result.status_code == 200 and "no-store" in result.headers["cache-control"]
    report = result.json()
    if available:
        assert report["ended"] is ended and "completed" in report
    else:
        assert report == status and "completed" not in report
