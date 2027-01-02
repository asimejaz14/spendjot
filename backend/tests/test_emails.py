from __future__ import annotations

import io
import uuid
from datetime import date, datetime, timezone
from decimal import Decimal

import pytest
from httpx import AsyncClient
from openpyxl import load_workbook

from app.core.config import settings
from app.core.security import create_access_token, create_unsubscribe_token
from app.services import email_service
from app.services.email_service import (
    build_pin_reset_email,
    build_weekly_recap_email,
    build_welcome_email,
    build_whats_new_email,
)
from app.services.pdf_report import clean, money, period_label
from app.services.recap_service import WeeklyStats

API = "/api/v1"
SECRET = {"X-Cron-Secret": "right-secret"}


@pytest.fixture
def outbox(monkeypatch: pytest.MonkeyPatch) -> list[dict]:
    sent: list[dict] = []

    async def fake_send(**message) -> bool:
        sent.append(message)
        return True

    monkeypatch.setattr(settings, "cron_secret", "right-secret")
    monkeypatch.setattr(email_service, "send_email", fake_send)
    return sent


async def _add_expense(client: AsyncClient, **fields) -> None:
    body = {"name": "Dinner", "amount": "2000", "category_id": 1}
    body["spent_at"] = datetime.now(timezone.utc).isoformat()
    assert (await client.post(f"{API}/expenses", json=body | fields)).status_code == 201


async def _recaps(client: AsyncClient) -> dict:
    return (await client.post(f"{API}/internal/weekly-recap", headers=SECRET)).json()


async def test_emails_are_on_by_default_and_the_switch_stops_them(auth_client, outbox):
    assert (await auth_client.get(f"{API}/me")).json()["email_updates"] is True
    await _add_expense(auth_client)
    assert (await _recaps(auth_client))["sent"] == 1

    r = await auth_client.patch(f"{API}/me", json={"email_updates": False})
    assert r.json()["email_updates"] is False
    assert (await _recaps(auth_client))["eligible"] == 0
    r = await auth_client.post(
        f"{API}/internal/announce/whats-new", json={"confirm_all": True}, headers=SECRET
    )
    assert r.json()["eligible"] == 0
    # Changing something else leaves the choice alone.
    r = await auth_client.patch(f"{API}/me", json={"theme": "dark"})
    assert r.json()["email_updates"] is False


async def test_the_switch_changes_the_real_account_while_demo_data_is_on(auth_client):
    assert (await auth_client.post(f"{API}/demo")).status_code == 204
    demo = {"X-Demo-Mode": "1"}
    r = await auth_client.patch(f"{API}/me", json={"email_updates": False}, headers=demo)
    assert r.json()["email_updates"] is False
    assert (await auth_client.get(f"{API}/me", headers=demo)).json()["email_updates"] is False
    assert (await auth_client.get(f"{API}/me")).json()["email_updates"] is False


async def test_unsubscribe_link_from_an_email_works_signed_out(auth_client, outbox):
    await _add_expense(auth_client)
    await _recaps(auth_client)
    token = outbox[-1]["unsubscribe_token"]
    assert f"/unsubscribe?token={token}" in outbox[-1]["html"]
    assert f"/unsubscribe?token={token}" in outbox[-1]["text"]

    signed_in = auth_client.headers.pop("Authorization")
    # Mail apps post this form body themselves.
    r = await auth_client.post(
        f"{API}/emails/unsubscribe",
        params={"token": token},
        data={"List-Unsubscribe": "One-Click"},
    )
    assert r.status_code == 204, r.text
    auth_client.headers["Authorization"] = signed_in
    assert (await auth_client.get(f"{API}/me")).json()["email_updates"] is False

    r = await auth_client.post(f"{API}/emails/resubscribe", params={"token": token})
    assert r.status_code == 204
    assert (await auth_client.get(f"{API}/me")).json()["email_updates"] is True


async def test_unsubscribe_tokens_only_unsubscribe(auth_client):
    me = uuid.UUID((await auth_client.get(f"{API}/me")).json()["id"])
    for bad in ("nonsense", create_access_token(me), create_unsubscribe_token(uuid.uuid4())):
        r = await auth_client.post(f"{API}/emails/unsubscribe", params={"token": bad})
        assert r.status_code == 404, bad
    auth_client.headers["Authorization"] = f"Bearer {create_unsubscribe_token(me)}"
    assert (await auth_client.get(f"{API}/me")).status_code == 401


async def test_mail_apps_get_the_one_click_headers(monkeypatch):
    seen = {}

    async def fake_resend(**message) -> bool:
        seen.update(message)
        return True

    monkeypatch.setattr(settings, "resend_api_key", "test")
    monkeypatch.setattr(email_service, "_send_via_resend", fake_resend)
    await email_service.send_email(
        to="a@example.com", subject="s", html="h", text="t", unsubscribe_token="abc"
    )
    assert "/api/v1/emails/unsubscribe?token=abc>" in seen["headers"]["List-Unsubscribe"]
    assert seen["headers"]["List-Unsubscribe-Post"] == "List-Unsubscribe=One-Click"
    await email_service.send_pin_reset_email("a@example.com", None, "123456")
    assert seen["headers"] == {}


def _stats(**changes) -> WeeklyStats:
    values = dict(
        week_total=Decimal("7300"), week_count=5, top_category="Grocery",
        top_category_amount=Decimal("6500"), month_label="August 2026",
        month_spent=Decimal("17100"), month_budget=Decimal("80000"),
        month_remaining=Decimal("62900"), month_pct=0.21, safe_per_day=Decimal("2096"),
        days_left=30,
    )
    return WeeklyStats(**(values | changes))


def test_every_email_uses_the_current_theme_and_escapes_names():
    name = "<b>Sam</b>"
    for _, html, _ in (
        build_welcome_email(name),
        build_pin_reset_email(name, "123456", 10),
        build_whats_new_email(name, "t"),
        build_weekly_recap_email(name, _stats(), "t"),
    ):
        assert "#225847" in html and "gradient" not in html
        assert "<b>Sam" not in html and "&lt;b&gt;Sam" in html


def test_recap_says_over_budget_instead_of_a_negative_amount():
    stats = _stats(month_remaining=Decimal("-1500"), month_pct=1.02, safe_per_day=None)
    _, html, text = build_weekly_recap_email("Sam", stats)
    assert "Rs 1,500 over budget" in html and "Rs 1,500 over budget" in text
    assert "-1,500" not in html


async def test_excel_export_has_a_summary_and_imports_again(auth_client):
    await _add_expense(auth_client, name="=1+1", amount="1234.50", description="Note")
    content = (await auth_client.get(f"{API}/expenses/export", params={"format": "xlsx"})).content
    wb = load_workbook(io.BytesIO(content))
    assert wb.sheetnames == ["Summary", "Expenses"]
    when, name, _, amount, _ = wb["Expenses"][2]
    assert isinstance(when.value, datetime) and amount.value == 1234.5
    assert name.data_type == "s"  # text, not a formula

    r = await auth_client.post(
        f"{API}/expenses/import/preview", files={"file": ("export.xlsx", content)}
    )
    assert r.status_code == 200, r.text
    (row,) = r.json()["rows"]
    assert (row["name"], row["amount"], row["category_id"]) == ("=1+1", "1234.50", 1)


@pytest.mark.parametrize("params", [{}, {"category_id": 1, "search": "din"}, {"search": "zzz"}])
async def test_pdf_export_handles_filters_and_unusual_text(auth_client, params):
    await _add_expense(auth_client, name="Dinner 🎉 کھانا", description="x" * 1900)
    r = await auth_client.get(f"{API}/expenses/export", params={"format": "pdf", **params})
    assert r.status_code == 200 and r.content[:4] == b"%PDF"


def test_report_text_helpers():
    assert period_label(date(2026, 12, 1), date(2026, 12, 31)) == "December 2026"
    assert period_label(date(2026, 12, 3), date(2026, 12, 9)) == "3 – 9 December 2026"
    assert period_label(date(2026, 1, 5), date(2026, 1, 5)) == "5 January 2026"
    assert period_label(date(2025, 1, 1), date(2027, 1, 2)) == "1 Jan 2025 – 2 Jan 2027"
    assert clean("Café 🎉 ₨5\nok") == "Café Rs5 ok"
    assert money(Decimal("1250.50")) == "Rs 1,251"
