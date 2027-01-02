"""Transactional email.

Two transports, preferred in order: the Resend HTTP API (works where outbound
SMTP ports are blocked, e.g. Render), then SMTP over implicit TLS (port 465).

Sends are best-effort: if email isn't configured or a send fails, we log and move
on — a signup must never fail because the mail provider is unreachable.

The HTML is hand-built for email clients (not browsers): table layout, fully
inline styles, a hidden preheader, bulletproof (VML) buttons for Outlook, a
fluid width with a small responsive `<style>` enhancement, and a forced light
color-scheme so dark-mode clients don't invert the design into poor contrast.

The weekly recap and "what's new" emails are optional: they carry an unsubscribe
link and are only sent while `User.email_updates` is on. Welcome and PIN emails
answer something the person just did, so they always go out.
"""
from __future__ import annotations

import logging
from decimal import ROUND_HALF_UP, Decimal
from email.message import EmailMessage
from html import escape
from typing import TYPE_CHECKING

import aiosmtplib
import httpx

from app.core import brand
from app.core.config import settings

if TYPE_CHECKING:
    from app.services.recap_service import WeeklyStats

logger = logging.getLogger("spendjot.email")

_INK, _MUTED, _LINE = brand.INK, brand.MUTED, brand.LINE
_BRAND, _SOFT, _PAGE = brand.BRAND, brand.BRAND_SOFT, brand.PAGE
_FONT_HEAD = "'Sora','Segoe UI',Roboto,Helvetica,Arial,sans-serif"
_FONT_BODY = "'Inter','Segoe UI',Roboto,Helvetica,Arial,sans-serif"


async def send_email(
    *, to: str, subject: str, html: str, text: str, unsubscribe_token: str | None = None
) -> bool:
    """Send one email via the best available transport.

    With `unsubscribe_token`, mail apps also show their own Unsubscribe button.

    Returns True if sent, False if skipped/failed. Never raises — a mail outage
    must not break the request that triggered it.
    """
    if not settings.emails_enabled:
        logger.info("Email skipped (no transport configured): to=%s subject=%s", to, subject)
        return False

    headers = {}
    if unsubscribe_token:
        # One-click unsubscribe (RFC 8058), which Gmail and Yahoo expect on bulk mail.
        url = f"{_app_url()}/api/v1/emails/unsubscribe?token={unsubscribe_token}"
        headers = {
            "List-Unsubscribe": f"<{url}>",
            "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
        }
    send = _send_via_resend if settings.resend_api_key else _send_via_smtp
    return await send(to=to, subject=subject, html=html, text=text, headers=headers)


async def _send_via_resend(
    *, to: str, subject: str, html: str, text: str, headers: dict[str, str]
) -> bool:
    """Send through the Resend HTTP API (https://resend.com/docs/api-reference)."""
    payload = {
        "from": f"{settings.smtp_from_name} <{settings.smtp_from_email}>",
        "to": [to],
        "subject": subject,
        "html": html,
        "text": text,
    }
    if headers:
        payload["headers"] = headers
    try:
        async with httpx.AsyncClient(timeout=20) as client:
            resp = await client.post(
                "https://api.resend.com/emails",
                headers={"Authorization": f"Bearer {settings.resend_api_key}"},
                json=payload,
            )
        if resp.is_success:
            logger.info(
                "Email sent via Resend: to=%s subject=%s id=%s",
                to, subject, resp.json().get("id"),
            )
            return True
        logger.warning(
            "Resend send failed: to=%s status=%s body=%s", to, resp.status_code, resp.text
        )
        return False
    except Exception as exc:  # noqa: BLE001 — never let email break the request
        logger.warning("Resend send error: to=%s error=%s", to, exc)
        return False


async def _send_via_smtp(
    *, to: str, subject: str, html: str, text: str, headers: dict[str, str]
) -> bool:
    """Send through SMTP over implicit TLS (port 465)."""
    message = EmailMessage()
    message["From"] = f"{settings.smtp_from_name} <{settings.smtp_from_email}>"
    message["To"] = to
    message["Subject"] = subject
    for key, value in headers.items():
        message[key] = value
    message.set_content(text)
    message.add_alternative(html, subtype="html")

    try:
        await aiosmtplib.send(
            message,
            hostname=settings.smtp_host,
            port=settings.smtp_port,
            username=settings.smtp_username,
            password=settings.smtp_password,
            use_tls=settings.smtp_use_tls,   # implicit TLS for port 465
            timeout=20,
        )
        logger.info("Email sent via SMTP: to=%s subject=%s", to, subject)
        return True
    except Exception as exc:  # noqa: BLE001 — never let email break the request
        logger.warning("SMTP send failed: to=%s error=%s", to, exc)
        return False


# ---------------------------------------------------------------------------
# Shared HTML building blocks
# ---------------------------------------------------------------------------

# Embedded styles: an enhancement layer for clients that honour <style>
# (Apple Mail, Gmail, iOS). Outlook ignores it and renders the fluid base.
# Only literal braces live here, so keep this OUT of any f-string.
_STYLE = """
  <style>
    :root { color-scheme: light; supported-color-schemes: light; }
    body, table, td { margin: 0; padding: 0; }
    img { border: 0; line-height: 100%; outline: none; text-decoration: none; }
    a { text-decoration: none; }
    @media only screen and (max-width: 600px) {
      .sj-pad { padding-left: 24px !important; padding-right: 24px !important; }
      .sj-hero { font-size: 34px !important; }
      .sj-h1 { font-size: 23px !important; }
      .sj-shell { padding: 24px 12px !important; }
    }
  </style>
"""

_TABLE = 'role="presentation" cellpadding="0" cellspacing="0" border="0"'


def _app_url() -> str:
    return settings.frontend_url.rstrip("/")


def _unsubscribe_url(token: str) -> str:
    return f"{_app_url()}/unsubscribe?token={token}"


def _preheader(text: str) -> str:
    """Hidden inbox-preview text; trailing entities stop the client from
    spilling body copy into the preview line."""
    filler = "&nbsp;&zwnj;" * 60
    return (
        f'<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;'
        f'font-size:1px;line-height:1px;color:{_PAGE};opacity:0;">{escape(text)}{filler}</div>'
    )


def _section(inner: str, *, top: int = 24) -> str:
    """One row of the card."""
    return f"""\
          <tr>
            <td class="sj-pad" style="padding:{top}px 40px 0;">
{inner}
            </td>
          </tr>"""


def _intro(heading: str, body: str) -> str:
    """The email's headline and opening line. Both are escaped here."""
    return _section(
        f"""\
              <h1 class="sj-h1" style="margin:0 0 10px;font-family:{_FONT_HEAD};font-size:26px;font-weight:700;letter-spacing:-0.02em;line-height:1.25;color:{_INK};">{escape(heading, quote=False)}</h1>
              <p style="margin:0;font-size:16px;line-height:1.6;color:{_MUTED};">{escape(body, quote=False)}</p>""",
        top=40,
    )


def _button(href: str, label: str) -> str:
    """Bulletproof CTA: a VML round-rect for Outlook, a plain anchor everywhere else."""
    vml_width = max(190, len(label) * 9 + 56)  # Outlook can't size to content
    return _section(
        f"""\
              <table {_TABLE}>
                <tr>
                  <td align="center" bgcolor="{_BRAND}" style="border-radius:12px;background:{_BRAND};">
                    <!--[if mso]>
                    <v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="{href}" style="height:48px;v-text-anchor:middle;width:{vml_width}px;" arcsize="25%" strokecolor="{_BRAND}" fillcolor="{_BRAND}">
                    <w:anchorlock/>
                    <center style="color:#ffffff;font-family:{_FONT_BODY};font-size:15px;font-weight:bold;">{label}</center>
                    </v:roundrect>
                    <![endif]-->
                    <!--[if !mso]><!-->
                    <a href="{href}" style="display:inline-block;padding:14px 28px;font-family:{_FONT_BODY};font-size:15px;font-weight:600;line-height:20px;color:#ffffff;text-decoration:none;border-radius:12px;">{label}</a>
                    <!--<![endif]-->
                  </td>
                </tr>
              </table>""",
        top=32,
    )


def _features(items: list[tuple[str, str]]) -> str:
    """Titled lines separated by hairlines."""
    rows = "\n".join(
        f"""\
                <tr>
                  <td style="padding:16px 0;border-top:1px solid {_LINE};">
                    <div style="font-size:16px;font-weight:600;line-height:1.4;color:{_INK};">{title}</div>
                    <div style="margin-top:3px;font-size:14px;line-height:1.55;color:{_MUTED};">{body}</div>
                  </td>
                </tr>"""
        for title, body in items
    )
    return _section(f'              <table {_TABLE} width="100%">\n{rows}\n              </table>')


def _shell(
    *, title: str, preheader: str, content: str, footer_note: str, unsubscribe_token: str | None = None
) -> str:
    """Wrap rows of `content` in the shared frame: logo, white card, footer."""
    app_url = _app_url()
    link = f"color:{_MUTED};text-decoration:underline;"
    links = ""
    if unsubscribe_token:
        links = f"""
                <p style="margin:10px 0 0;font-size:13px;line-height:1.6;color:{_MUTED};">
                  <a href="{_unsubscribe_url(unsubscribe_token)}" style="{link}">Unsubscribe</a>
                  &nbsp;&middot;&nbsp;
                  <a href="{app_url}/settings#emails" style="{link}">Email settings</a>
                </p>"""

    return (
        '<!doctype html>\n'
        '<html lang="en" xmlns="http://www.w3.org/1999/xhtml" '
        'xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">\n'
        '<head>\n'
        '  <meta charset="utf-8">\n'
        '  <meta name="viewport" content="width=device-width, initial-scale=1">\n'
        '  <meta http-equiv="X-UA-Compatible" content="IE=edge">\n'
        '  <meta name="color-scheme" content="light">\n'
        '  <meta name="supported-color-schemes" content="light">\n'
        f'  <title>{title}</title>\n'
        '  <!--[if mso]><style>* { font-family: "Segoe UI", Arial, sans-serif !important; }</style><![endif]-->\n'
        + _STYLE +
        '</head>\n'
        f'<body style="margin:0;padding:0;background:{_PAGE};">\n'
        + _preheader(preheader) +
        f'''
  <table {_TABLE} width="100%" bgcolor="{_PAGE}" style="background:{_PAGE};">
    <tr>
      <td class="sj-shell" align="center" style="padding:40px 16px;">
        <!--[if mso]><table {_TABLE} width="560"><tr><td><![endif]-->
        <table {_TABLE} width="100%" style="width:100%;max-width:560px;font-family:{_FONT_BODY};text-align:left;">
          <tr>
            <td style="padding:0 4px 20px;">
              <a href="{app_url}" style="text-decoration:none;">
                <table {_TABLE}>
                  <tr>
                    <td><img src="{app_url}/brand/email-logo.png" width="36" height="36" alt="" style="display:block;border:0;"></td>
                    <td style="padding-left:10px;font-family:{_FONT_HEAD};font-size:20px;font-weight:700;letter-spacing:-0.02em;color:{_INK};">Spend<span style="color:{_BRAND};">Jot</span></td>
                  </tr>
                </table>
              </a>
            </td>
          </tr>
          <tr>
            <td bgcolor="#ffffff" style="background:#ffffff;border:1px solid {_LINE};border-radius:16px;padding-bottom:40px;">
              <table {_TABLE} width="100%">
{content}
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:24px 4px 0;">
                <p style="margin:0;font-size:13px;line-height:1.6;color:{_MUTED};">{footer_note}</p>{links}
            </td>
          </tr>
        </table>
        <!--[if mso]></td></tr></table><![endif]-->
      </td>
    </tr>
  </table>
</body>
</html>'''
    )


def _unsubscribe_text(token: str | None) -> str:
    return f"\n\nUnsubscribe: {_unsubscribe_url(token)}" if token else ""


# ---------------------------------------------------------------------------
# Welcome email
# ---------------------------------------------------------------------------

def build_welcome_email(display_name: str | None) -> tuple[str, str, str]:
    """Return (subject, html, text) for the signup welcome email."""
    name = _first_name(display_name)
    greeting = f"Welcome, {name}" if name else "Welcome to Spend Jot"
    intro = "Your account is ready. Here are three good places to start."
    app_url = _app_url()
    subject = "Welcome to Spend Jot"
    features = [
        ("Add your first expense", "A name and an amount is enough. The category usually fills itself in."),
        ("Set a monthly budget", "You’ll see what’s left and what’s safe to spend each day."),
        ("Keep track of loans", "Note who owes you, and who you owe, until it’s settled."),
    ]
    footer = "You’re getting this because you just created a Spend Jot account."

    text = (
        f"{greeting}\n\n{intro}\n\n"
        + "".join(f"• {t}: {b}\n" for t, b in features)
        + f"\nOpen Spend Jot: {app_url}\n\n{footer}"
    )
    html = _shell(
        title=subject,
        preheader=intro,
        content="\n".join(
            [_intro(greeting, intro), _features(features), _button(app_url, "Open Spend Jot")]
        ),
        footer_note=footer,
    )
    return subject, html, text


async def send_welcome_email(to_email: str, display_name: str | None) -> None:
    subject, html, text = build_welcome_email(display_name)
    await send_email(to=to_email, subject=subject, html=html, text=text)


# ---------------------------------------------------------------------------
# Weekly recap email
# ---------------------------------------------------------------------------

def _pkr(amount: Decimal | int | float | None) -> str:
    """Whole-rupee PKR, e.g. 'Rs 12,500'."""
    if amount is None:
        return "—"
    return f"Rs {int(Decimal(str(amount)).quantize(Decimal(1), ROUND_HALF_UP)):,}"


def _first_name(display_name: str | None) -> str:
    return (display_name or "").strip().split(" ")[0]


def _budget_lines(stats: "WeeklyStats") -> tuple[str, str]:
    """("Rs 62,900 left", "Safe to spend Rs 2,096 a day for 30 days"); the second may be empty."""
    remaining = stats.month_remaining or Decimal(0)
    if remaining < 0:
        return f"{_pkr(-remaining)} over budget", ""
    safe = ""
    if stats.safe_per_day is not None and remaining > 0:
        days = "1 day" if stats.days_left == 1 else f"{stats.days_left} days"
        safe = f"Safe to spend {_pkr(stats.safe_per_day)} a day for {days}"
    return f"{_pkr(remaining)} left", safe


def _budget_block(stats: "WeeklyStats") -> str:
    pct = stats.month_pct or 0
    filled = max(0, min(100, round(pct * 100)))
    # The same steps as the budget bars in the app.
    color = brand.ROSE if pct >= 1 else brand.AMBER if pct >= 0.75 else brand.RAMP[1]
    cell = "height:10px;font-size:0;line-height:0;"
    bar = ""
    if filled:
        bar += f'<td width="{filled}%" bgcolor="{color}" style="background:{color};border-radius:5px;{cell}">&nbsp;</td>'
    if filled < 100:
        bar += f'<td style="{cell}">&nbsp;</td>'
    left, safe = _budget_lines(stats)
    left_color = brand.ROSE if (stats.month_remaining or 0) < 0 else _INK
    safe_row = f'<div style="margin-top:2px;font-size:14px;color:{_MUTED};">{safe}</div>' if safe else ""
    return _section(
        f"""\
              <table {_TABLE} width="100%">
                <tr>
                  <td style="font-size:16px;font-weight:600;color:{_INK};">{stats.month_label} budget</td>
                  <td align="right" style="font-size:14px;color:{_MUTED};">{_pkr(stats.month_spent)} of {_pkr(stats.month_budget)}</td>
                </tr>
              </table>
              <table {_TABLE} width="100%" bgcolor="{_LINE}" style="margin:12px 0;background:{_LINE};border-radius:5px;">
                <tr>{bar}</tr>
              </table>
              <div style="font-size:15px;font-weight:600;color:{left_color};">{left}</div>
              {safe_row}""",
        top=28,
    )


def build_weekly_recap_email(
    display_name: str | None, stats: "WeeklyStats", unsubscribe_token: str | None = None
) -> tuple[str, str, str]:
    """Return (subject, html, text) for the weekly spending recap."""
    name = _first_name(display_name)
    greeting = f"Here's your week, {name}" if name else "Here's your week"
    intro = "What you spent over the last 7 days."
    app_url = _app_url()
    week_word = "expense" if stats.week_count == 1 else "expenses"
    subject = f"Your week: {_pkr(stats.week_total)} spent"
    preheader = f"{stats.week_count} {week_word} in the last 7 days."
    if stats.top_category:
        preheader += f" Most went on {stats.top_category}."
    footer = "You’re getting this because you added expenses this week."

    lines = [
        greeting,
        "",
        f"You spent {_pkr(stats.week_total)} across {stats.week_count} {week_word} in the last 7 days.",
    ]
    if stats.top_category:
        lines.append(f"Most went on {stats.top_category} ({_pkr(stats.top_category_amount)}).")
    if stats.month_budget is not None:
        left, safe = _budget_lines(stats)
        lines += [
            "",
            f"{stats.month_label} budget: {_pkr(stats.month_spent)} of {_pkr(stats.month_budget)}. {left}.",
        ]
        if safe:
            lines.append(f"{safe}.")
    lines += ["", f"Open Spend Jot: {app_url}", "", footer]
    text = "\n".join(lines) + _unsubscribe_text(unsubscribe_token)

    top_row = ""
    if stats.top_category:
        top_row = f"""
                <tr>
                  <td style="padding:16px 24px;border-top:1px solid #4C7A6B;">
                    <table {_TABLE} width="100%">
                      <tr>
                        <td style="font-size:14px;color:#CFE0DA;">Most went on</td>
                        <td align="right" style="font-size:15px;font-weight:600;color:#ffffff;">{escape(stats.top_category)}, {_pkr(stats.top_category_amount)}</td>
                      </tr>
                    </table>
                  </td>
                </tr>"""
    hero = _section(
        f"""\
              <table {_TABLE} width="100%" bgcolor="{_BRAND}" style="background:{_BRAND};border-radius:16px;">
                <tr>
                  <td style="padding:24px 24px 22px;">
                    <div style="font-size:14px;font-weight:600;color:#CFE0DA;">Spent this week</div>
                    <div class="sj-hero" style="margin:6px 0 4px;font-family:{_FONT_HEAD};font-size:42px;font-weight:700;letter-spacing:-0.02em;line-height:1.15;color:#ffffff;">{_pkr(stats.week_total)}</div>
                    <div style="font-size:14px;color:#CFE0DA;">across {stats.week_count} {week_word}</div>
                  </td>
                </tr>{top_row}
              </table>"""
    )
    parts = [_intro(greeting, intro), hero]
    if stats.month_budget is not None:
        parts.append(_budget_block(stats))
    parts.append(_button(app_url, "See your dashboard"))

    html = _shell(
        title=subject,
        preheader=preheader,
        content="\n".join(parts),
        footer_note=footer,
        unsubscribe_token=unsubscribe_token,
    )
    return subject, html, text


async def send_weekly_recap_email(
    to_email: str, display_name: str | None, stats: "WeeklyStats", unsubscribe_token: str
) -> bool:
    subject, html, text = build_weekly_recap_email(display_name, stats, unsubscribe_token)
    return await send_email(
        to=to_email, subject=subject, html=html, text=text, unsubscribe_token=unsubscribe_token
    )


# ---------------------------------------------------------------------------
# PIN reset email
# ---------------------------------------------------------------------------

def build_pin_reset_email(
    display_name: str | None, code: str, minutes: int
) -> tuple[str, str, str]:
    """Return (subject, html, text) for the forgot-PIN one-time code."""
    name = _first_name(display_name)
    intro = f"{f'Hi {name}, enter' if name else 'Enter'} this code in Spend Jot to choose a new PIN."
    ignore = "Didn’t ask for this? You can ignore this email. Your PIN won’t change."
    footer = "Never share this code with anyone. We won’t ask you for it."
    subject = "Your Spend Jot PIN reset code"

    text = (
        f"{intro}\n\n{code}\n\n"
        f"It expires in {minutes} minutes.\n\n{ignore}\n\n{footer}"
    )
    # Letter-spacing rather than real spaces, so the code copies cleanly.
    code_box = _section(
        f"""\
              <table {_TABLE} width="100%" bgcolor="{_SOFT}" style="background:{_SOFT};border-radius:16px;">
                <tr>
                  <td align="center" style="padding:26px 12px 24px;">
                    <div class="sj-hero" style="font-family:{_FONT_HEAD};font-size:40px;font-weight:700;letter-spacing:10px;line-height:1.1;color:{_BRAND};padding-left:10px;">{code}</div>
                    <div style="margin-top:10px;font-size:14px;color:{_MUTED};">Expires in {minutes} minutes</div>
                  </td>
                </tr>
              </table>"""
    )
    note = _section(
        f'              <p style="margin:0;font-size:14px;line-height:1.6;color:{_MUTED};">{ignore}</p>'
    )
    html = _shell(
        title=subject,
        preheader=f"It expires in {minutes} minutes.",
        content="\n".join([_intro("Reset your PIN", intro), code_box, note]),
        footer_note=footer,
    )
    return subject, html, text


async def send_pin_reset_email(to_email: str, display_name: str | None, code: str) -> bool:
    subject, html, text = build_pin_reset_email(
        display_name, code, settings.otp_expire_minutes
    )
    return await send_email(to=to_email, subject=subject, html=html, text=text)


# ---------------------------------------------------------------------------
# "What's new" product announcement
# ---------------------------------------------------------------------------

def build_whats_new_email(
    display_name: str | None, unsubscribe_token: str | None = None
) -> tuple[str, str, str]:
    """Return (subject, html, text) for the bulk-add / month-picker release note."""
    name = _first_name(display_name)
    greeting = f"Hi {name}, here's what's new" if name else "Here's what's new"
    intro = "A few upgrades to make tracking quicker."
    cta_url = f"{_app_url()}/dashboard"
    subject = "New in Spend Jot: add many expenses at once"
    preheader = "Paste straight from Excel, look back at any month, and a fresh new look."
    footer = "You’re getting this because you have a Spend Jot account."
    features = [
        ("Add many expenses at once",
         "Type several rows, paste straight from Excel or Google Sheets, or import a file."),
        ("Look back at any month",
         "Pick a previous month on your dashboard to see exactly where it went."),
        ("A fresh, faster feel",
         "A new forest-green look, a smarter date picker and smoother menus."),
    ]

    text = (
        f"{greeting}\n\n{intro}\n\n"
        + "".join(f"• {t}: {b}\n" for t, b in features)
        + f"\nCatch up on your spending: {cta_url}\n\n{footer}"
        + _unsubscribe_text(unsubscribe_token)
    )
    html = _shell(
        title=subject,
        preheader=preheader,
        content="\n".join(
            [
                _intro(greeting, intro),
                _features(features),
                _button(cta_url, "Catch up on your spending"),
            ]
        ),
        footer_note=footer,
        unsubscribe_token=unsubscribe_token,
    )
    return subject, html, text


async def send_whats_new_email(
    to_email: str, display_name: str | None, unsubscribe_token: str | None = None
) -> bool:
    subject, html, text = build_whats_new_email(display_name, unsubscribe_token)
    return await send_email(
        to=to_email, subject=subject, html=html, text=text, unsubscribe_token=unsubscribe_token
    )
