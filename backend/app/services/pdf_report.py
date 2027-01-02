"""The downloadable PDF expense report.

Page one is the summary (total, key figures, categories, months); after it comes
every expense, grouped by month. Everything is drawn from small flowables rather
than reportlab Tables, which keeps thousands of rows quick to lay out.
"""
from __future__ import annotations

import io
import unicodedata
from collections import defaultdict
from dataclasses import dataclass
from datetime import date, datetime
from decimal import ROUND_HALF_UP, Decimal
from functools import lru_cache
from pathlib import Path

from reportlab.lib.colors import HexColor, white
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen.canvas import Canvas
from reportlab.platypus import BaseDocTemplate, CondPageBreak, Flowable, Frame, PageTemplate, Spacer

from app.core import brand
from app.core.timeutils import MONTH_ABBR, MONTH_NAMES, as_local
from app.models.expense import Expense

_FONT_DIR = Path(__file__).resolve().parent.parent / "assets" / "fonts"
BODY, BOLD, HEAD = "Inter", "Inter-SemiBold", "Sora-Bold"
for _name in (BODY, BOLD, HEAD):
    pdfmetrics.registerFont(TTFont(_name, str(_FONT_DIR / f"{_name}.ttf")))
_GLYPHS = pdfmetrics.getFont(BODY).face.charToGlyph

GREEN = HexColor(brand.BRAND)
INK = HexColor(brand.INK)
MUTED = HexColor(brand.MUTED)
LINE = HexColor(brand.LINE)
RAMP = [HexColor(c) for c in brand.RAMP]
ON_GREEN = HexColor("#CFE0DA")  # quiet text on the green card

MARGIN = 17 * mm
WIDTH = A4[0] - 2 * MARGIN


@dataclass
class ReportInfo:
    """What the report covers. `start`/`end` are local dates, both included."""

    start: date
    end: date
    created: datetime
    name: str | None = None
    category: str | None = None
    search: str | None = None
    # Set when there were more expenses than one file holds.
    limited_to: int | None = None


# ---------------------------------------------------------------- text helpers


def money(value: Decimal | int | float) -> str:
    return f"Rs {int(Decimal(value).quantize(Decimal(1), ROUND_HALF_UP)):,}"


def period_label(start: date, end: date) -> str:
    """"December 2026", "3 – 9 December 2026" or "1 Jan 2025 – 2 Jan 2027"."""
    if (start.year, start.month) == (end.year, end.month):
        month = f"{MONTH_NAMES[start.month - 1]} {start.year}"
        next_day = date.fromordinal(end.toordinal() + 1)
        if start.day == 1 and next_day.day == 1:
            return month
        return f"{start.day} {month}" if start == end else f"{start.day} – {end.day} {month}"
    return f"{_day(start)} – {_day(end)}"


def _day(d: date) -> str:
    return f"{d.day} {MONTH_ABBR[d.month - 1]} {d.year}"


@lru_cache(maxsize=4096)
def clean(text: str) -> str:
    """One line of text the embedded fonts can draw: emoji go, accents simplify."""
    out = []
    for ch in text.replace("₨", "Rs"):
        if ch.isspace():
            out.append(" ")
        elif ord(ch) in _GLYPHS:
            out.append(ch)
        else:
            plain = [c for c in unicodedata.normalize("NFKD", ch) if ord(c) in _GLYPHS]
            if plain:
                out.extend(plain)
            elif unicodedata.category(ch)[0] in "LN":
                out.append("?")  # another script: show that something was there
    return " ".join("".join(out).split())


def _wrap(text: str, font: str, size: float, width: float) -> list[str]:
    """Break text into lines, splitting any single word that is too long."""
    if pdfmetrics.stringWidth(text, font, size) <= width:
        return [text]
    lines, line = [], ""
    for word in text.split(" "):
        trial = f"{line} {word}" if line else word
        if pdfmetrics.stringWidth(trial, font, size) <= width:
            line = trial
            continue
        if line:
            lines.append(line)
        while pdfmetrics.stringWidth(word, font, size) > width:
            cut = len(word) - 1
            while cut > 1 and pdfmetrics.stringWidth(word[:cut], font, size) > width:
                cut -= 1
            lines.append(word[:cut])
            word = word[cut:]
        line = word
    return [*lines, line]


def _fit(text: str, font: str, size: float, width: float) -> str:
    """Shorten to one line with an ellipsis."""
    if pdfmetrics.stringWidth(text, font, size) <= width:
        return text
    while text and pdfmetrics.stringWidth(text + "…", font, size) > width:
        text = text[:-1]
    return text.rstrip() + "…"


def _text(c: Canvas, x: float, y: float, text: str, font=BODY, size=9.0, color=INK, right=False):
    c.setFont(font, size)
    c.setFillColor(color)
    (c.drawRightString if right else c.drawString)(x, y, text)


def _logo(c: Canvas, x: float, y: float, size: float) -> None:
    """The app mark and wordmark; (x, y) is the mark's bottom left."""
    c.saveState()
    c.translate(x, y + size)
    c.scale(size / 80, -size / 80)
    c.setFillColor(GREEN)
    c.roundRect(0, 0, 80, 80, 22, stroke=0, fill=1)
    c.translate(-3, -1)
    c.setStrokeColor(white)
    c.setLineWidth(12.6)
    c.setLineCap(1)
    c.setLineJoin(1)
    p = c.beginPath()
    p.moveTo(56, 33)
    p.lineTo(56, 60)
    p.curveTo(56, 69, 51.67, 73.5, 43, 73.5)
    p.curveTo(35.33, 73.5, 31, 68.83, 30, 59.5)
    c.drawPath(p)
    c.setFillColor(white)
    c.circle(56, 17.5, 8.6, stroke=0, fill=1)
    c.restoreState()
    font_size = size * 0.62
    base = y + size * 0.29
    _text(c, x + size * 1.32, base, "Spend", HEAD, font_size)
    offset = pdfmetrics.stringWidth("Spend", HEAD, font_size)
    _text(c, x + size * 1.32 + offset, base, "Jot", HEAD, font_size, GREEN)


# ------------------------------------------------------------------- flowables


class Block(Flowable):
    """A full-width flowable of fixed height."""

    def __init__(self, height: float):
        super().__init__()
        self.width, self.height = WIDTH, height

    def wrap(self, *_):
        return self.width, self.height


class Masthead(Block):
    def __init__(self, title: str, lines: list[str]):
        self.title = _wrap(title, HEAD, 25, WIDTH)
        self.lines = [part for line in lines for part in _wrap(line, BODY, 9.5, WIDTH)]
        super().__init__(23 * mm + len(self.title) * 31 + len(self.lines) * 14)

    def draw(self):
        c = self.canv
        y = self.height - 9 * mm
        _logo(c, 0, y, 9 * mm)
        _text(c, WIDTH, y + 3.1 * mm, "Expense report", BOLD, 9.5, MUTED, right=True)
        y -= 20 * mm
        for line in self.title:
            _text(c, -1, y, line, HEAD, 25)
            y -= 31
        y += 10
        for line in self.lines:
            _text(c, 0, y, line, BODY, 9.5, MUTED)
            y -= 14


class TotalCard(Block):
    """The green card: the total, then three figures about it."""

    def __init__(self, total: str, facts: list[tuple[str, str, str]]):
        super().__init__(53 * mm)
        self.total, self.facts = total, facts

    def draw(self):
        c, pad = self.canv, 8 * mm
        c.setFillColor(GREEN)
        c.roundRect(0, 0, WIDTH, self.height, 5 * mm, stroke=0, fill=1)
        _text(c, pad, self.height - 11 * mm, "Total spent", BOLD, 9.5, ON_GREEN)
        _text(c, pad - 1, self.height - 24.5 * mm, self.total, HEAD, 33, white)

        c.setStrokeColor(HexColor("#4C7A6B"))
        c.setLineWidth(0.6)
        c.line(pad, 21.5 * mm, WIDTH - pad, 21.5 * mm)
        column = (WIDTH - 2 * pad) / len(self.facts)
        for i, (label, value, hint) in enumerate(self.facts):
            x = pad + i * column
            room = column - 5 * mm
            _text(c, x, 15.5 * mm, label, BODY, 8, ON_GREEN)
            _text(c, x, 10 * mm, _fit(value, BOLD, 12, room), BOLD, 12, white)
            _text(c, x, 5.9 * mm, _fit(hint, BODY, 8, room), BODY, 8, ON_GREEN)


class Heading(Block):
    def __init__(self, text: str):
        super().__init__(9 * mm)
        self.text = text

    def draw(self):
        _text(self.canv, 0, 4 * mm, self.text, HEAD, 13)


class Categories(Block):
    """One bar split by category, then a row for each."""

    ROW = 6.1 * mm

    def __init__(self, items: list[tuple[str, Decimal]], total: Decimal):
        self.items, self.total = items, total
        super().__init__(10 * mm + len(items) * self.ROW)

    def draw(self):
        c, gap = self.canv, 0.5 * mm
        bar_h, y = 4.5 * mm, self.height - 4.5 * mm
        c.saveState()
        clip = c.beginPath()
        clip.roundRect(0, y, WIDTH, bar_h, bar_h / 2)
        c.clipPath(clip, stroke=0, fill=0)
        x = 0.0
        for i, (_, amount) in enumerate(self.items):
            w = WIDTH * float(amount / self.total)
            c.setFillColor(RAMP[min(i, len(RAMP) - 1)])
            c.rect(x, y, max(w - gap, 0.3), bar_h, stroke=0, fill=1)
            x += w
        c.restoreState()

        y -= 5.5 * mm
        for i, (name, amount) in enumerate(self.items):
            base = y - self.ROW / 2 - 1.1 * mm
            share = float(amount / self.total) * 100
            c.setFillColor(RAMP[min(i, len(RAMP) - 1)])
            c.roundRect(0, base - 0.35 * mm, 3 * mm, 3 * mm, 0.9 * mm, stroke=0, fill=1)
            _text(c, 6 * mm, base, _fit(name, BODY, 9.5, WIDTH * 0.55), BODY, 9.5)
            pct = "under 1%" if 0 < share < 1 else f"{share:.0f}%"
            _text(c, WIDTH - 34 * mm, base, pct, BODY, 9, MUTED, right=True)
            _text(c, WIDTH, base, money(amount), BOLD, 9.5, right=True)
            y -= self.ROW
            if i < len(self.items) - 1:
                c.setStrokeColor(LINE)
                c.setLineWidth(0.4)
                c.line(6 * mm, y, WIDTH, y)


class Bars(Block):
    """Spending over time. Each bar carries its own figure, so there is no axis."""

    def __init__(self, points: list[tuple[str, str, Decimal]]):
        super().__init__(41 * mm)
        self.points = points  # (label, year shown under it or "", amount)

    def draw(self):
        c, n = self.canv, len(self.points)
        floor, room = 9 * mm, 26 * mm
        top = max((float(v) for *_, v in self.points), default=0) or 1
        slot = WIDTH / n
        bar = min(slot * 0.62, 15 * mm)
        size = 7.5 if slot > 12 * mm else 5.6
        for i, (label, year, value) in enumerate(self.points):
            x = i * slot + slot / 2
            h = room * float(value) / top
            if h > 0:
                r = min(1.3 * mm, h / 2, bar / 2)
                c.setFillColor(GREEN if float(value) == top else RAMP[3])
                c.drawPath(_bar_path(c, x - bar / 2, floor, bar, h, r), stroke=0, fill=1)
                c.setFont(BOLD, size)
                c.setFillColor(INK)
                c.drawCentredString(x, floor + h + 1.5 * mm, _short(value))
            c.setFont(BODY, max(size, 6.2))
            c.setFillColor(MUTED)
            c.drawCentredString(x, floor - 4 * mm, label)
            if year:
                c.drawCentredString(x, floor - 7.6 * mm, year)
        c.setStrokeColor(LINE)
        c.setLineWidth(0.6)
        c.line(0, floor, WIDTH, floor)


def _bar_path(c: Canvas, x: float, y: float, w: float, h: float, r: float):
    """A bar rounded at the top only."""
    k = r * 0.45  # how far a curve's handles sit from the corner
    p = c.beginPath()
    p.moveTo(x, y)
    p.lineTo(x, y + h - r)
    p.curveTo(x, y + h - k, x + k, y + h, x + r, y + h)
    p.lineTo(x + w - r, y + h)
    p.curveTo(x + w - k, y + h, x + w, y + h - k, x + w, y + h - r)
    p.lineTo(x + w, y)
    p.close()
    return p


def _short(value: Decimal) -> str:
    """158096 becomes "158k"."""
    v = float(value)
    if v >= 999_500:
        return f"{v / 1_000_000:.1f}m".replace(".0", "")
    if v >= 9_950:
        return f"{v / 1000:.0f}k"
    if v >= 1000:
        return f"{v / 1000:.1f}k".replace(".0", "")
    return f"{v:.0f}"


@dataclass
class Row:
    when: datetime
    name: list[str]
    note: list[str]
    category: str
    amount: str
    height: float


DATE_X, NAME_X, CATEGORY_X = 0.0, 33 * mm, 112 * mm
NAME_W = CATEGORY_X - NAME_X - 5 * mm
CATEGORY_W = 38 * mm
LINE_H, NOTE_H = 4.3 * mm, 3.7 * mm


def _row(e: Expense) -> Row:
    name = _wrap(clean(e.name) or "Expense", BOLD, 9, NAME_W)
    note_text = clean(e.description or "")
    note = _wrap(note_text, BODY, 8, NAME_W) if note_text else []
    return Row(
        when=as_local(e.spent_at),
        name=name,
        note=note,
        category=_fit(clean(e.category.name) if e.category else "", BODY, 9, CATEGORY_W),
        amount=money(e.amount),
        height=3.5 * mm + len(name) * LINE_H + len(note) * NOTE_H,
    )


class Ledger(Flowable):
    """A month of expenses. Splits between rows, repeating its heading each time."""

    HEAD_H = 17.5 * mm

    def __init__(self, title: str, hint: str, total: str, rows: list[Row], continued=False):
        super().__init__()
        self.title, self.hint, self.total = title, hint, total
        self.rows, self.continued = rows, continued
        self.width = WIDTH
        self.height = self.HEAD_H + sum(r.height for r in rows)

    def wrap(self, *_):
        return self.width, self.height

    def split(self, _width, available):
        room, count = available - self.HEAD_H, 0
        while count < len(self.rows) and self.rows[count].height <= room:
            room -= self.rows[count].height
            count += 1
        # Never leave a heading with a single row under it, or a single row behind.
        if count < 2:
            return []
        if len(self.rows) - count == 1 and count > 2:
            count -= 1
        rest = self.rows[count:]
        args = (self.title, self.hint, self.total)
        return [
            Ledger(*args, self.rows[:count], self.continued),
            *([Ledger(*args, rest, True)] if rest else []),
        ]

    def draw(self):
        c, y = self.canv, self.height - 5 * mm
        _text(c, 0, y, self.title, HEAD, 13)
        x = pdfmetrics.stringWidth(self.title, HEAD, 13) + 3 * mm
        _text(c, x, y, "continued" if self.continued else self.hint, BODY, 9, MUTED)
        if not self.continued:
            _text(c, WIDTH, y, self.total, HEAD, 11, GREEN, right=True)
        y -= 9 * mm
        c.setStrokeColor(GREEN)
        c.setLineWidth(1)
        c.line(0, y - 2.5 * mm, WIDTH, y - 2.5 * mm)
        for x, label in ((DATE_X, "Date"), (NAME_X, "Expense"), (CATEGORY_X, "Category")):
            _text(c, x, y, label, BOLD, 8, GREEN)
        _text(c, WIDTH, y, "Amount", BOLD, 8, GREEN, right=True)

        y = self.height - self.HEAD_H
        for i, row in enumerate(self.rows):
            base = y - 4.9 * mm
            _text(c, DATE_X, base, f"{row.when.day} {MONTH_ABBR[row.when.month - 1]}", BODY, 9)
            clock = row.when.strftime("%I:%M %p").lstrip("0")
            _text(c, DATE_X + 13 * mm, base, clock, BODY, 8, MUTED)
            _text(c, CATEGORY_X, base, row.category, BODY, 9, MUTED)
            _text(c, WIDTH, base, row.amount, BOLD, 9, right=True)
            for n, line in enumerate(row.name):
                _text(c, NAME_X, base - n * LINE_H, line, BOLD, 9)
            base -= (len(row.name) - 1) * LINE_H + NOTE_H + 0.3 * mm
            for n, line in enumerate(row.note):
                _text(c, NAME_X, base - n * NOTE_H, line, BODY, 8, MUTED)
            y -= row.height
            if i < len(self.rows) - 1:
                c.setStrokeColor(LINE)
                c.setLineWidth(0.4)
                c.line(0, y, WIDTH, y)


class Note(Block):
    def __init__(self, text: str):
        super().__init__(12 * mm)
        self.text = text

    def draw(self):
        _text(self.canv, 0, 5 * mm, self.text, BODY, 9, MUTED)


# -------------------------------------------------------------------- document


class _NumberedCanvas(Canvas):
    """Holds pages back until the end, so each can say "2 of 9"."""

    def __init__(self, *args, footer: str = "", **kwargs):
        super().__init__(*args, **kwargs)
        self._pages: list[dict] = []
        self._footer = footer

    def showPage(self):
        self._pages.append(dict(self.__dict__))
        self._startPage()

    def save(self):
        for i, state in enumerate(self._pages, start=1):
            self.__dict__.update(state)
            y = 10 * mm
            _text(self, MARGIN, y, self._footer, BODY, 8, MUTED)
            page = f"Page {i} of {len(self._pages)}"
            _text(self, A4[0] - MARGIN, y, page, BODY, 8, MUTED, right=True)
            super().showPage()
        super().save()


def _by_category(expenses: list[Expense]) -> list[tuple[str, Decimal]]:
    sums: dict[str, Decimal] = defaultdict(Decimal)
    for e in expenses:
        sums[clean(e.category.name) if e.category else "Other"] += e.amount
    return sorted(sums.items(), key=lambda kv: -kv[1])


def _over_time(expenses: list[Expense], info: ReportInfo) -> tuple[str, list]:
    """Bars by month, or by year once there are too many months to read."""
    months = (info.end.year - info.start.year) * 12 + info.end.month - info.start.month + 1
    yearly = months > 30
    sums: dict[tuple[int, int], Decimal] = defaultdict(Decimal)
    for e in expenses:
        when = as_local(e.spent_at)
        sums[(when.year, 0 if yearly else when.month)] += e.amount
    if yearly:
        years = range(info.start.year, info.end.year + 1)
        return "Spending by year", [(str(y), "", sums[(y, 0)]) for y in years]
    points = []
    for i in range(months):
        y, m = divmod(info.start.year * 12 + info.start.month - 1 + i, 12)
        show_year = i == 0 or m == 0
        points.append((MONTH_ABBR[m], str(y) if show_year else "", sums[(y, m + 1)]))
    return "Spending by month", points


def build_pdf(expenses: list[Expense], total: Decimal, info: ReportInfo) -> bytes:
    """`expenses` come newest first, as the app lists them."""
    period = period_label(info.start, info.end)
    created = f"Created {_day(info.created.date())}"
    name = clean(info.name or "")
    lines = [f"Prepared for {name}  ·  {created}" if name else created]
    only = [clean(info.category)] if info.category else []
    if info.search:
        only.append(f"names containing “{clean(info.search)}”")
    if only:
        lines.append("Only " + ", ".join(only))

    story: list[Flowable] = [Masthead(period, lines), Spacer(1, 3 * mm)]
    if expenses:
        # A period still running is averaged over the days so far.
        last = min(info.end, info.created.date())
        days = max((last - info.start).days + 1, 1)
        biggest = max(expenses, key=lambda e: e.amount)
        story.append(
            TotalCard(
                money(total),
                [
                    ("Expenses", f"{len(expenses):,}", "in this period"),
                    ("Daily average", money(total / days), f"over {days:,} {'day' if days == 1 else 'days'}"),
                    ("Biggest expense", money(biggest.amount), clean(biggest.name) or "Expense"),
                ],
            )
        )
        by_category = _by_category(expenses)
        if len(by_category) > 1 and total > 0:
            story += [Spacer(1, 9 * mm), Heading("Where it went"), Categories(by_category, total)]
        heading, points = _over_time(expenses, info)
        if len(points) > 1:
            story += [CondPageBreak(60 * mm), Spacer(1, 9 * mm), Heading(heading), Bars(points)]

        groups: dict[tuple[int, int], list[Expense]] = defaultdict(list)
        for e in expenses:
            when = as_local(e.spent_at)
            groups[(when.year, when.month)].append(e)
        for (year, month), items in groups.items():
            count = f"{len(items):,} {'expense' if len(items) == 1 else 'expenses'}"
            story += [
                Spacer(1, 10 * mm),
                Ledger(
                    f"{MONTH_NAMES[month - 1]} {year}",
                    count,
                    money(sum((e.amount for e in items), Decimal(0))),
                    [_row(e) for e in items],
                ),
            ]
        if info.limited_to:
            story.append(
                Note(
                    f"This file holds the latest {info.limited_to:,} expenses. "
                    "Choose a shorter period to get the rest."
                )
            )
    else:
        story += [TotalCard(money(0), [("Expenses", "0", "in this period")])]

    buf = io.BytesIO()
    doc = BaseDocTemplate(
        buf,
        pagesize=A4,
        title=f"SpendJot expenses, {period}",
        author="SpendJot",
        subject="Expense report",
    )
    frame = Frame(
        MARGIN, 18 * mm, WIDTH, A4[1] - 34 * mm,
        leftPadding=0, rightPadding=0, topPadding=0, bottomPadding=0,
    )
    doc.addPageTemplates(PageTemplate(id="report", frames=[frame]))
    footer = f"SpendJot expense report  ·  {period}"
    doc.build(story, canvasmaker=lambda *a, **k: _NumberedCanvas(*a, footer=footer, **k))
    return buf.getvalue()
