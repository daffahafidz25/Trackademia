"""Semester Wrapped: when it is open, and the year-in-review numbers computed from the user's own rows."""

from collections import Counter
from dataclasses import dataclass
from datetime import UTC, datetime

from django.db.models import Count, Sum, Value
from django.db.models.functions import Coalesce, Lower

from accounts.models import User
from catalog.models import Course
from core.timeutil import WIB, aware
from myfile.models import FileItem
from tasks.models import Task

from .models import FocusSession

DAYS = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"]


def wrapped_now() -> datetime:
    """Separate function so tests can freeze time."""
    return datetime.now(WIB)


@dataclass(frozen=True)
class WrappedSemester:
    term: str
    start: datetime
    end: datetime  # exclusive WIB boundary for activity
    opens: datetime
    closes: datetime  # exclusive WIB boundary for viewing

    def status(self, now: datetime) -> dict:
        # The preview also becomes a final report while the viewing window is open.
        next_change = next(boundary for boundary in (self.opens, self.end, self.closes) if boundary > now)
        return {
            "term": self.term,
            "available": self.opens <= now < self.closes,
            "opensAt": self.opens.isoformat(),
            "closesAt": self.closes.isoformat(),
            "serverTime": now.astimezone(WIB).isoformat(),
            "changesAt": next_change.isoformat(),
        }


def wrapped_semester(now: datetime) -> WrappedSemester:
    """Genap = Feb–Jun (open Jun–Jul), Ganjil = Aug–Dec (open Dec–Jan)."""
    local = now.astimezone(WIB)
    year = local.year
    if 2 <= local.month <= 7:
        return WrappedSemester("Genap", datetime(year, 2, 1, tzinfo=WIB), datetime(year, 7, 1, tzinfo=WIB), datetime(year, 6, 1, tzinfo=WIB), datetime(year, 8, 1, tzinfo=WIB))
    if local.month == 1:
        year -= 1
    return WrappedSemester("Ganjil", datetime(year, 8, 1, tzinfo=WIB), datetime(year + 1, 1, 1, tzinfo=WIB), datetime(year, 12, 1, tzinfo=WIB), datetime(year + 1, 2, 1, tzinfo=WIB))


def persona(completed: int, on_time_rate: float | None, focus_minutes: float) -> str:
    if not completed and not focus_minutes:
        return "The Fresh Starter"
    if on_time_rate is not None and on_time_rate >= 90:
        return "The Deadline Slayer"
    if focus_minutes >= 600:
        return "The Deep Focus Master"
    return "The Consistent Learner"


def wrapped_report(user: User, semester: WrappedSemester, now: datetime) -> dict:
    window = semester.status(now)
    start, end = semester.start.astimezone(UTC), semester.end.astimezone(UTC)

    completed = list(Task.objects.filter(user=user, done_at__gte=start, done_at__lt=end).values_list("done_at", "deadline"))
    days: Counter[int] = Counter()
    hours: Counter[int] = Counter()
    on_time = 0
    lead_seconds = 0.0
    for done_at, deadline in completed:
        done = aware(done_at)
        local = done.astimezone(WIB)
        days[local.weekday()] += 1
        hours[local.hour] += 1
        margin = (aware(deadline) - done).total_seconds()
        lead_seconds += margin
        on_time += margin >= 0

    # Workload follows the deadline, including tasks still open and tasks finished in another term.
    ranking = [
        {"key": row["key"], "course": row["name"], "tasks": row["tasks"]}
        for row in Course.objects.filter(user=user, tasks__user=user, tasks__deadline__gte=start, tasks__deadline__lt=end)
        .values("id", "key", "name")
        .annotate(tasks=Count("tasks"))
        .order_by("-tasks", Lower("name"), "key")
    ]
    file_counts = dict(
        FileItem.objects.filter(user=user, created_at__gte=start, created_at__lt=end).values_list("source_kind").annotate(n=Count("id")).values_list("source_kind", "n")
    )
    focus = list(
        FocusSession.objects.filter(user=user, ended_at__gte=start, ended_at__lt=end)
        .annotate(course=Coalesce("course_name", Value("Fokus bebas")))
        .values("course")
        .annotate(seconds=Sum("duration_seconds"), sessions=Count("id"))
        .order_by("-seconds", "course")
    )

    count = len(completed)
    rate = round(on_time / count * 100, 1) if count else None
    avg_minutes = lead_seconds / count / 60 if count else None
    total_minutes = sum(row["seconds"] for row in focus) / 60
    # In a tie, keep the earliest weekday/hour as the headline. The chart retains every count.
    peak_day = max(range(7), key=lambda day: days[day])
    peak_hour = max(range(24), key=lambda hour: hours[hour])
    return {
        **window,
        "start": semester.start.date().isoformat(),
        "end": semester.end.date().isoformat(),
        "ended": now >= semester.end,
        "completed": count,
        "topCourse": ranking[0]["course"] if ranking else None,
        "courseRanking": ranking,
        "onTimeCount": on_time,
        "onTimeRate": rate,
        "averageLeadMinutes": avg_minutes,
        "averageLeadHours": round(avg_minutes / 60, 1) if count else None,
        "productiveDay": DAYS[peak_day] if count else None,
        "weekdayCounts": [days[day] for day in range(7)],
        "peakHour": peak_hour if count else None,
        "peakHourCount": hours[peak_hour],
        "files": sum(file_counts.values()),
        "taskFiles": file_counts.get("tugas", 0),
        "focusMinutes": total_minutes,
        "focusSessions": sum(row["sessions"] for row in focus),
        "focusByCourse": [{"course": row["course"], "minutes": row["seconds"] / 60} for row in focus],
        "persona": persona(count, rate, total_minutes),
    }
