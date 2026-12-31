from __future__ import annotations

from datetime import datetime, timedelta, timezone

from httpx import AsyncClient

from app.core import timeutils
from app.core.timeutils import now_local

LOANS = "/api/v1/loans"


def day(offset: int = 0) -> str:
    return (now_local().date() + timedelta(days=offset)).isoformat()


async def _loan(client: AsyncClient, **over) -> dict:
    body = {"direction": "lent", "person": "Ali", "amount": "10000", "loan_date": day(-10), **over}
    r = await client.post(LOANS, json=body)
    assert r.status_code == 201, r.text
    return r.json()


async def _pay(client: AsyncClient, loan: dict, amount: str, on: str | None = None):
    return await client.post(
        f"{LOANS}/{loan['id']}/payments", json={"amount": amount, "paid_on": on or day()}
    )


async def test_new_loan_is_open_until_repaid(auth_client: AsyncClient):
    loan = await _loan(auth_client, person="  Ali  ", note="For rent", due_date=day(5))
    assert loan["person"] == "Ali"
    assert (loan["repaid"], loan["remaining"]) == ("0.00", "10000.00")
    assert loan["settled_on"] is None and not loan["is_overdue"]


async def test_partial_payments_settle_the_loan_and_undo_reopens_it(auth_client: AsyncClient):
    loan = await _loan(auth_client)
    partial = (await _pay(auth_client, loan, "4000", day(-3))).json()
    assert (partial["repaid"], partial["remaining"]) == ("4000.00", "6000.00")
    assert partial["settled_on"] is None

    done = (await _pay(auth_client, loan, "6000", day(-1))).json()
    assert done["remaining"] == "0.00"
    assert done["settled_on"] == day(-1)
    assert [p["amount"] for p in done["payments"]] == ["4000.00", "6000.00"]
    assert (await _pay(auth_client, loan, "1")).json()["error"]["code"] == "already_settled"

    last = done["payments"][-1]["id"]
    r = await auth_client.delete(f"{LOANS}/{loan['id']}/payments/{last}")
    assert r.json()["remaining"] == "6000.00"
    assert r.json()["settled_on"] is None


async def test_payment_rules(auth_client: AsyncClient):
    loan = await _loan(auth_client)
    over = await _pay(auth_client, loan, "10001")
    assert over.status_code == 400
    assert over.json()["error"]["message"] == "Only Rs 10,000 is left on this loan."
    early = await _pay(auth_client, loan, "100", day(-11))
    assert early.json()["error"]["code"] == "invalid_payment_date"
    assert (await _pay(auth_client, loan, "0")).status_code == 422


async def test_totals_are_split_by_direction_and_skip_settled(auth_client: AsyncClient):
    a = await _loan(auth_client, amount="5000", due_date=day(-1))
    await _pay(auth_client, a, "1000")
    b = await _loan(auth_client, person="Sara", amount="700")
    await _pay(auth_client, b, "700")
    await _loan(auth_client, direction="borrowed", person="Omar", amount="3000")

    d = (await auth_client.get(LOANS)).json()
    assert d["lent"] == {"remaining": "4000.00", "open_count": 1, "overdue_count": 1}
    assert d["borrowed"] == {"remaining": "3000.00", "open_count": 1, "overdue_count": 0}
    assert [x["person"] for x in d["items"]] == ["Ali", "Omar", "Sara"]


async def test_overdue_starts_the_local_day_after_the_due_date(auth_client: AsyncClient, monkeypatch):
    await _loan(auth_client, loan_date="2026-12-01", due_date="2026-12-31")

    async def overdue_at(hour: int) -> int:
        now = datetime(2026, 12, 31, hour, 30, tzinfo=timezone.utc)
        monkeypatch.setattr(timeutils, "now_utc", lambda: now)
        return (await auth_client.get(LOANS)).json()["lent"]["overdue_count"]

    assert await overdue_at(18) == 0  # 11:30 PM on the due date in Pakistan
    assert await overdue_at(19) == 1  # 12:30 AM the next day


async def test_edit_loan(auth_client: AsyncClient):
    loan = await _loan(auth_client, due_date=day(5), note="x")
    await _pay(auth_client, loan, "4000", day(-5))
    url = f"{LOANS}/{loan['id']}"

    r = await auth_client.patch(url, json={"person": "Ali Khan", "amount": "8000"})
    assert (r.json()["person"], r.json()["remaining"]) == ("Ali Khan", "4000.00")
    assert r.json()["due_date"] == day(5) and r.json()["note"] == "x"  # untouched

    r = await auth_client.patch(url, json={"due_date": None, "note": None})
    assert r.json()["due_date"] is None and r.json()["note"] is None

    for body, code in (
        ({"amount": "3999"}, "amount_below_repaid"),
        ({"loan_date": day(-4)}, "invalid_loan_date"),
        ({"due_date": day(-11)}, "invalid_due_date"),
    ):
        r = await auth_client.patch(url, json=body)
        assert (r.status_code, r.json()["error"]["code"]) == (400, code)


async def test_delete_loan_with_payments(auth_client: AsyncClient):
    loan = await _loan(auth_client)
    await _pay(auth_client, loan, "4000")
    assert (await auth_client.delete(f"{LOANS}/{loan['id']}")).status_code == 204
    assert (await auth_client.get(LOANS)).json()["items"] == []


async def test_loans_do_not_count_as_spending(auth_client: AsyncClient):
    await _pay(auth_client, await _loan(auth_client), "4000")
    summary = (await auth_client.get("/api/v1/dashboard/summary")).json()
    assert summary["month_total"] == "0.00"


async def test_loans_are_private_to_their_owner(auth_client: AsyncClient):
    loan = await _loan(auth_client)
    pay = (await _pay(auth_client, loan, "100")).json()["payments"][0]["id"]
    r = await auth_client.post(
        "/api/v1/auth/signup", json={"email": "other@example.com", "pin": "654321"}
    )
    auth_client.headers["Authorization"] = f"Bearer {r.json()['access_token']}"

    url = f"{LOANS}/{loan['id']}"
    assert (await auth_client.get(LOANS)).json()["items"] == []
    assert (await auth_client.patch(url, json={"person": "X"})).status_code == 404
    assert (await _pay(auth_client, loan, "100")).status_code == 404
    assert (await auth_client.delete(f"{url}/payments/{pay}")).status_code == 404
    assert (await auth_client.delete(url)).status_code == 404
