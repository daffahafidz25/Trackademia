"""Time helpers. Everything is stored in UTC; the UI and the academic calendar think in WIB."""

from datetime import UTC, datetime, timedelta, timezone

#: Waktu Indonesia Barat (UTC+7, no daylight saving)
WIB = timezone(timedelta(hours=7))


def utcnow() -> datetime:
    return datetime.now(UTC)


def aware(dt: datetime | None) -> datetime | None:
    """Tag naive datetimes as UTC. Django returns aware values with USE_TZ, but rows written by older tools
    (or raw SQL) may not be — browsers would otherwise read them as local time ("7 jam lalu" for a fresh upload)."""
    return dt.replace(tzinfo=UTC) if dt is not None and dt.tzinfo is None else dt


def start_of_week_wib(now: datetime) -> datetime:
    """Senin 00.00 WIB of the week containing `now`."""
    local = now.astimezone(WIB)
    return (local - timedelta(days=local.weekday())).replace(hour=0, minute=0, second=0, microsecond=0)
