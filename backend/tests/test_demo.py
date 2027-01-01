"""Demo mode shows a separate account; the real one is never read or changed."""
from __future__ import annotations

from datetime import timedelta

import pytest
from sqlalchemy import select

from app.core.timeutils import add_months, now_local
from app.models.user import User
from app.services import announcement_service, demo_service, recap_service

API = "/api/v1"
DEMO = {"X-Demo-Mode": "1"}


async def _real_data(client) -> None:
    resp = await client.post(
        f"{API}/expenses",
        json={"name": "Real secret", "amount": "777", "category_id": 1},
    )
    assert resp.status_code == 201, resp.text
    today = now_local().date().isoformat()
    resp = await client.post(
        f"{API}/loans",
        json={"direction": "lent", "person": "Real person", "amount": "50", "loan_date": today},
    )
    assert resp.status_code == 201, resp.text


async def _snapshot(client) -> dict:
    paths = ["me", "expenses", "loans", "budgets", "tokens", "dashboard/summary"]
    return {p: (await client.get(f"{API}/{p}")).json() for p in paths}


@pytest.mark.asyncio
async def test_demo_shows_only_demo_data(auth_client):
    await _real_data(auth_client)
    assert (await auth_client.post(f"{API}/demo")).status_code == 204

    me = (await auth_client.get(f"{API}/me", headers=DEMO)).json()
    assert me["is_demo"] and me["display_name"] == demo_service.DEMO_NAME
    assert me["email"] == demo_service.DEMO_EMAIL

    for path in ["me", "expenses?page_size=100", "loans", "budgets", "dashboard/summary",
                 "dashboard/insights", "expenses?search=Real"]:
        resp = await auth_client.get(f"{API}/{path}", headers=DEMO)
        assert resp.status_code == 200, resp.text
        assert "Real" not in resp.text and "asim@example.com" not in resp.text, path


@pytest.mark.asyncio
async def test_nothing_done_in_demo_reaches_the_real_account(auth_client):
    await _real_data(auth_client)
    before = await _snapshot(auth_client)
    await auth_client.post(f"{API}/demo")

    real_id = before["expenses"]["items"][0]["id"]
    resp = await auth_client.delete(f"{API}/expenses/{real_id}", headers=DEMO)
    assert resp.status_code == 404
    for method, path, body in [
        ("post", "expenses", {"name": "Take one", "amount": "5", "category_id": 1}),
        ("patch", "me", {"display_name": "Changed", "theme": "dark"}),
        ("put", "budgets", {"category_id": None, "amount": "1"}),
        ("post", "tokens", {"name": "Siri"}),
    ]:
        resp = await auth_client.request(method.upper(), f"{API}/{path}", json=body, headers=DEMO)
        assert resp.status_code < 300, resp.text
    resp = await auth_client.post(
        f"{API}/auth/change-pin",
        json={"current_pin": "123456", "new_pin": "654321"},
        headers=DEMO,
    )
    assert resp.status_code == 409

    assert await _snapshot(auth_client) == before


@pytest.mark.asyncio
async def test_every_past_month_has_data_and_filters_work(auth_client):
    await auth_client.post(f"{API}/demo")
    now = now_local()
    for back in range(1, demo_service.MONTHS_BACK + 1):
        month = add_months(now, -back).strftime("%Y-%m")
        summary = (
            await auth_client.get(f"{API}/dashboard/summary?month={month}", headers=DEMO)
        ).json()
        assert summary["expense_count"] >= 35, month
        assert 90_000 < float(summary["month_total"]) < 260_000, month

    categories = (await auth_client.get(f"{API}/categories", headers=DEMO)).json()
    for c in categories:
        found = (
            await auth_client.get(f"{API}/expenses?category_id={c['id']}", headers=DEMO)
        ).json()
        assert found["total"] > 0, c["slug"]

    later = (now + timedelta(minutes=1)).isoformat()
    future = await auth_client.get(f"{API}/expenses", params={"start": later}, headers=DEMO)
    assert future.json()["total"] == 0

    loans = (await auth_client.get(f"{API}/loans", headers=DEMO)).json()
    assert loans["lent"]["overdue_count"] == 1
    assert loans["lent"]["open_count"] == 3 and loans["borrowed"]["open_count"] == 1


@pytest.mark.asyncio
async def test_turning_it_on_again_resets_the_data(auth_client):
    await auth_client.post(f"{API}/demo")
    url = f"{API}/expenses?page_size=1"
    first = (await auth_client.get(url, headers=DEMO)).json()
    await auth_client.post(
        f"{API}/expenses", json={"name": "Take one", "amount": "5", "category_id": 1}, headers=DEMO
    )
    await auth_client.post(f"{API}/demo")
    again = (await auth_client.get(url, headers=DEMO)).json()
    assert (again["total"], again["total_amount"]) == (first["total"], first["total_amount"])


@pytest.mark.asyncio
async def test_demo_needs_sign_in(client):
    assert (await client.post(f"{API}/demo")).status_code == 401
    assert (await client.get(f"{API}/me", headers=DEMO)).status_code == 401


@pytest.mark.asyncio
async def test_demo_accounts_get_no_emails(auth_client, sessionmaker_, monkeypatch):
    await _real_data(auth_client)
    await auth_client.post(f"{API}/demo")
    sent: list[str] = []

    async def fake_send(email, *args):
        sent.append(email)
        return True

    monkeypatch.setattr(recap_service, "send_weekly_recap_email", fake_send)
    monkeypatch.setattr(announcement_service, "send_whats_new_email", fake_send)
    async with sessionmaker_() as db:
        assert len((await db.scalars(select(User))).all()) == 2
        await recap_service.send_weekly_recaps(db)
        await announcement_service.send_whats_new(db)
    assert sent == ["asim@example.com"] * 2
