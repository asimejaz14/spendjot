from __future__ import annotations

import io
from datetime import datetime, timedelta, timezone

import pytest

from httpx import AsyncClient
from openpyxl import load_workbook

from app.core import timeutils
from app.core.categories import SEED_CATEGORIES
from app.core.timeutils import now_local

EXPENSES = "/api/v1/expenses"


async def _add(client: AsyncClient, name: str, amount: str, cat: int, when: datetime):
    return await client.post(
        EXPENSES,
        json={"name": name, "amount": amount, "category_id": cat, "spent_at": when.isoformat()},
    )


async def test_summary_reflects_current_month(auth_client: AsyncClient):
    now = datetime.now(timezone.utc)
    await auth_client.post(
        EXPENSES,
        json={"name": "Dinner", "amount": "2000", "category_id": 1, "spent_at": now.isoformat()},
    )
    await auth_client.post(
        EXPENSES,
        json={"name": "Bill", "amount": "5000", "category_id": 2, "spent_at": now.isoformat()},
    )
    resp = await auth_client.get("/api/v1/dashboard/summary")
    assert resp.status_code == 200
    data = resp.json()
    assert data["month_total"] == "7000.00"
    assert data["expense_count"] == 2
    assert data["top_category"]["slug"] == "utility"
    assert len(data["by_category"]) == 2
    assert len(data["recent"]) == 2


async def test_monthly_series_has_requested_points(auth_client: AsyncClient):
    resp = await auth_client.get("/api/v1/dashboard/monthly", params={"months": 6})
    assert resp.status_code == 200
    assert len(resp.json()["points"]) == 6


async def test_categories_endpoint(auth_client: AsyncClient):
    resp = await auth_client.get("/api/v1/categories")
    assert resp.status_code == 200
    slugs = [c["slug"] for c in resp.json()]
    expected = [c["slug"] for c in sorted(SEED_CATEGORIES, key=lambda c: c["sort_order"])]
    assert slugs == expected


async def test_insights_month_over_month(auth_client: AsyncClient):
    now = now_local()
    first = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    last_month = first - timedelta(days=5)  # a date in the previous month

    # Last month: 10,000 (food 6,000, travel 4,000)
    await _add(auth_client, "Old food", "6000", 1, last_month)
    await _add(auth_client, "Old travel", "4000", 5, last_month)
    # This month: 15,000 (food 12,000, travel 3,000) -> +50% overall, food is top mover
    await _add(auth_client, "Dinner", "9000", 1, now)
    await _add(auth_client, "Lunch", "3000", 1, now)
    await _add(auth_client, "Cab", "3000", 5, now)

    r = await auth_client.get("/api/v1/dashboard/insights")
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["this_month_total"] == "15000.00"
    assert d["last_month_total"] == "10000.00"
    assert abs(d["delta_pct"] - 0.5) < 1e-6
    assert d["top_mover"]["category_id"] == 1
    assert d["top_mover"]["delta"] == "6000.00"
    assert d["biggest_expense"]["name"] == "Dinner"
    assert d["biggest_expense"]["amount"] == "9000.00"


async def test_insights_empty(auth_client: AsyncClient):
    r = await auth_client.get("/api/v1/dashboard/insights")
    assert r.status_code == 200
    d = r.json()
    assert d["this_month_total"] == "0.00"
    assert d["last_month_total"] == "0.00"
    assert d["delta_pct"] is None
    assert d["top_mover"] is None
    assert d["biggest_expense"] is None


async def test_update_profile_theme(auth_client: AsyncClient):
    resp = await auth_client.patch("/api/v1/me", json={"theme": "dark", "display_name": "Asim"})
    assert resp.status_code == 200
    assert resp.json()["theme"] == "dark"
    assert resp.json()["display_name"] == "Asim"


async def test_month_param_scopes_dashboard_to_past_month(auth_client: AsyncClient):
    now = now_local()
    first = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    prev = first - timedelta(days=3)  # a date in the previous month
    key = f"{prev.year:04d}-{prev.month:02d}"

    await _add(auth_client, "Old dinner", "3000", 1, prev)
    await _add(auth_client, "This month", "500", 2, now)

    s = (await auth_client.get("/api/v1/dashboard/summary", params={"month": key})).json()
    assert s["month_total"] == "3000.00"
    assert s["expense_count"] == 1

    d = (await auth_client.get("/api/v1/dashboard/daily", params={"month": key})).json()
    # A finished month has a real value for every day (no future "None" days).
    assert all(p["total"] is not None for p in d["points"])
    assert sum(float(p["total"]) for p in d["points"]) == 3000.0

    i = (await auth_client.get("/api/v1/dashboard/insights", params={"month": key})).json()
    assert i["this_month_total"] == "3000.00"

    p = (await auth_client.get("/api/v1/budgets/progress", params={"month": key})).json()
    assert p["overall"]["spent"] == "3000.00"

    bad = await auth_client.get("/api/v1/dashboard/summary", params={"month": "2026-13"})
    assert bad.status_code == 422


# ------------------------------------------------ month edges in local time (UTC+5)

DEC_LAST = datetime(2026, 12, 31, 18, 59, tzinfo=timezone.utc)  # 31 Dec, 11:59 PM PKT
JAN_FIRST = datetime(2026, 12, 31, 19, 0, tzinfo=timezone.utc)  # 1 Jan, 12:00 AM PKT


@pytest.mark.parametrize(
    "now",
    [
        datetime(2026, 12, 31, 21, 0, tzinfo=timezone.utc),  # 1 Jan 2 AM PKT, still Dec in UTC
        datetime(2027, 1, 1, 6, 0, tzinfo=timezone.utc),
    ],
)
async def test_months_split_at_local_midnight(auth_client: AsyncClient, monkeypatch, now):
    monkeypatch.setattr(timeutils, "now_utc", lambda: now)
    await _add(auth_client, "New Year's Eve", "300", 1, DEC_LAST)
    await _add(auth_client, "Midnight snack", "700", 1, JAN_FIRST)

    async def get(path: str, **params):
        r = await auth_client.get(f"/api/v1/{path}", params=params)
        assert r.status_code == 200, r.text
        return r.json()

    for params, label, total in (
        ({}, "January 2027", "700.00"),
        ({"month": "2027-01"}, "January 2027", "700.00"),
        ({"month": "2026-12"}, "December 2026", "300.00"),
    ):
        summary = await get("dashboard/summary", **params)
        assert (summary["month_label"], summary["month_total"]) == (label, total)
        progress = await get("budgets/progress", **params)
        assert (progress["month_label"], progress["overall"]["spent"]) == (label, total)

    insights = await get("dashboard/insights")
    assert insights["this_month_total"] == "700.00"
    assert insights["last_month_total"] == "300.00"

    monthly = await get("dashboard/monthly", months=2)
    assert [(p["month"], p["total"]) for p in monthly["points"]] == [
        ("2026-12", "300.00"),
        ("2027-01", "700.00"),
    ]


async def test_daily_series_uses_local_day(auth_client: AsyncClient, monkeypatch):
    monkeypatch.setattr(
        timeutils, "now_utc", lambda: datetime(2027, 1, 1, 6, 0, tzinfo=timezone.utc)
    )
    await _add(auth_client, "Late night", "700", 1, JAN_FIRST)
    await _add(auth_client, "New Year's Eve", "300", 1, DEC_LAST)

    jan = (await auth_client.get("/api/v1/dashboard/daily")).json()["points"]
    assert jan[0]["total"] == "700.00"
    assert jan[1]["total"] is None  # 2 Jan hasn't happened yet

    dec = (
        await auth_client.get("/api/v1/dashboard/daily", params={"month": "2026-12"})
    ).json()["points"]
    assert dec[30]["total"] == "300.00"


async def test_export_shows_local_time(auth_client: AsyncClient):
    await _add(auth_client, "Midnight snack", "700", 1, JAN_FIRST)
    r = await auth_client.get("/api/v1/expenses/export", params={"format": "xlsx"})
    wb = load_workbook(io.BytesIO(r.content))
    assert wb["Expenses"]["A2"].value == datetime(2027, 1, 1, 0, 0)
    assert wb["Summary"]["B3"].value == "1 January 2027"


def test_weekday_phrases_use_local_day(monkeypatch):
    from app.services import parse_service

    # Friday 1 Jan 2 AM PKT; Thursday 31 Dec in UTC.
    now = datetime(2026, 12, 31, 21, 0, tzinfo=timezone.utc)
    monkeypatch.setattr(parse_service, "now_utc", lambda: now)
    spent_at, _ = parse_service._parse_date("lunch 500 thursday")
    assert timeutils.as_local(spent_at).date().isoformat() == "2026-12-31"
