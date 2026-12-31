"""Datetime helpers: store and query in UTC, group by the app's local calendar.

Rule of thumb: every datetime that touches the DB is timezone-aware UTC. When a
value comes back naive (e.g. from SQLite in tests) we treat it as UTC. This keeps
date filtering correct and identical across Postgres and SQLite.

Days and months, however, follow `settings.app_timezone`: 2 AM on 1 January in
Pakistan is still 31 December in UTC, but belongs to January. `month_start`,
`add_months` and `month_reference` return local datetimes, so wrap them in
`as_utc` before using them in a query (SQLite drops the offset otherwise).
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from app.core.config import settings

LOCAL_TZ = ZoneInfo(settings.app_timezone)


def now_utc() -> datetime:
    return datetime.now(timezone.utc)


def as_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def as_local(dt: datetime) -> datetime:
    return as_utc(dt).astimezone(LOCAL_TZ)


def now_local() -> datetime:
    return as_local(now_utc())


def month_start(dt: datetime) -> datetime:
    """Local midnight on the first day of `dt`'s local month."""
    dt = as_local(dt)
    return dt.replace(day=1, hour=0, minute=0, second=0, microsecond=0)


def add_months(dt: datetime, months: int) -> datetime:
    """Shift to the first day of the month `months` away from `dt`'s month."""
    base = month_start(dt)
    total = (base.year * 12 + (base.month - 1)) + months
    year, month = divmod(total, 12)
    return base.replace(year=year, month=month + 1)


MONTH_NAMES = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
]
MONTH_ABBR = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
]


def month_reference(month: str | None) -> datetime:
    """The "as of" instant for a month-scoped view.

    `month` is "YYYY-MM". None, the current month, or any future month resolve
    to *now*, so current-month views keep their "so far" semantics. A past
    month resolves to its last second, so "days elapsed" covers the full month
    and nothing is treated as still to come.
    """
    now = now_local()
    if not month:
        return now
    year, mon = (int(p) for p in month.split("-"))
    if not 1 <= mon <= 12:
        raise ValueError("month must be YYYY-MM")
    start = now.replace(year=year, month=mon, day=1, hour=0, minute=0, second=0, microsecond=0)
    if start >= month_start(now):
        return now
    return add_months(start, 1) - timedelta(seconds=1)
