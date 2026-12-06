"""Semester & academic period derived from the user's angkatan (profile).

Rule (UI): semester 1 starts in **July of the angkatan year**, each semester lasts 6 months.
  angkatan 2025, Nov 2026 → 16 months since Jul 2025 → semester 3
  angkatan 2026, Nov 2026 →  4 months since Jul 2026 → semester 1
Jul–Dec = semester Gasal, Jan–Jun = semester Genap.
"""

from datetime import date, timedelta

from django.conf import settings


def semester_range(start: date | None = None, end: date | None = None) -> tuple[date, date]:
    """Masa perkuliahan: the dates the user set in Pengaturan → Akademik, else SEMESTER_START + SEMESTER_WEEKS (env)."""
    s = start or settings.SEMESTER_START
    return s, end or s + timedelta(days=settings.SEMESTER_WEEKS * 7 - 1)


def first_weekday(start: date, weekday: int) -> date:
    """First date on/after `start` that falls on `weekday` (0 = Senin … 6 = Minggu) — a jadwal's first meeting."""
    return start + timedelta(days=(weekday - start.weekday()) % 7)


def semester_number(angkatan: int | None, today: date | None = None) -> int | None:
    if not angkatan:
        return None
    today = today or date.today()
    months = (today.year - angkatan) * 12 + (today.month - 7)
    return max(1, months // 6 + 1)


def semester_label(angkatan: int | None, today: date | None = None) -> str:
    """"Semester 3" — falls back to SEMESTER from the env when the profile has no angkatan yet."""
    n = semester_number(angkatan, today)
    return f"Semester {n}" if n else settings.SEMESTER


def period_label(today: date | None = None) -> str:
    """"Gasal 2026/2027" (Jul–Dec) or "Genap 2026/2027" (Jan–Jun)."""
    today = today or date.today()
    if today.month >= 7:
        return f"Gasal {today.year}/{today.year + 1}"
    return f"Genap {today.year - 1}/{today.year}"
