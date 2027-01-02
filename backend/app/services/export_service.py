"""Excel (.xlsx) workbooks. The PDF lives in pdf_report."""
from __future__ import annotations

import io
from collections import defaultdict
from decimal import Decimal

from openpyxl import Workbook
from openpyxl.chart import BarChart, Reference
from openpyxl.chart.shapes import GraphicalProperties
from openpyxl.drawing.line import LineProperties
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.worksheet.worksheet import Worksheet

from app.core import brand
from app.core.timeutils import MONTH_ABBR, as_local
from app.models.expense import Expense
from app.services.pdf_report import ReportInfo, period_label

# The importer looks for a sheet with this name first.
EXPENSES_SHEET = "Expenses"

_MONEY = '"Rs "#,##0'
_BAR_LENGTH = 24


def _hex(color: str) -> str:
    return color.lstrip("#")


def _font(size: int = 11, color: str = brand.INK, bold: bool = False) -> Font:
    return Font(name="Calibri", size=size, color=_hex(color), bold=bold)


_HAIRLINE = Border(bottom=Side(style="thin", color=_hex(brand.LINE)))


def style_header(ws: Worksheet, row: int, columns: range, right: tuple[int, ...] = ()) -> None:
    """A brand-green heading row."""
    ws.row_dimensions[row].height = 26
    for col in columns:
        cell = ws.cell(row=row, column=col)
        cell.font = _font(color="#FFFFFF", bold=True)
        cell.fill = PatternFill("solid", fgColor=_hex(brand.BRAND))
        cell.alignment = Alignment(
            vertical="center", horizontal="right" if col in right else "left", indent=1
        )


def _put(ws: Worksheet, row: int, col: int, value, **font) -> None:
    cell = ws.cell(row=row, column=col, value=value)
    if isinstance(value, str):
        cell.data_type = "s"  # a name like "=A1" is text, never a formula
    cell.font = _font(**font)
    cell.alignment = Alignment(vertical="center", indent=1)


def build_xlsx(expenses: list[Expense], total: Decimal, info: ReportInfo) -> bytes:
    wb = Workbook()
    _summary_sheet(wb.active, expenses, total, info)
    _expenses_sheet(wb.create_sheet(EXPENSES_SHEET), expenses)
    wb.properties.title = f"SpendJot expenses, {period_label(info.start, info.end)}"
    wb.properties.creator = "SpendJot"
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def _summary_sheet(
    ws: Worksheet, expenses: list[Expense], total: Decimal, info: ReportInfo
) -> None:
    ws.title = "Summary"
    ws.sheet_view.showGridLines = False
    ws.sheet_properties.tabColor = _hex(brand.BRAND)
    for col, width in zip("ABCDE", (3, 30, 17, 12, 34)):
        ws.column_dimensions[col].width = width

    _put(ws, 2, 2, "SpendJot", size=12, color=brand.BRAND, bold=True)
    _put(ws, 3, 2, period_label(info.start, info.end), size=22, bold=True)
    ws.row_dimensions[3].height = 34
    created = f"{info.created.day} {MONTH_ABBR[info.created.month - 1]} {info.created.year}"
    lines = [f"Prepared for {info.name}, {created}" if info.name else f"Created {created}"]
    only = [info.category] if info.category else []
    if info.search:
        only.append(f"names containing “{info.search}”")
    if only:
        lines.append("Only " + ", ".join(only))
    if info.limited_to:
        lines.append(f"Holds the latest {info.limited_to:,} expenses. Choose a shorter period for the rest.")
    row = 4
    for line in lines:
        _put(ws, row, 2, line, color=brand.MUTED)
        row += 1

    # Total, on brand green like the app's own total card.
    row += 1
    for r in (row, row + 1):
        for col in range(2, 6):
            ws.cell(row=r, column=col).fill = PatternFill("solid", fgColor=_hex(brand.BRAND))
    _put(ws, row, 2, "Total spent", color="#CFE0DA", bold=True)
    _put(ws, row + 1, 2, float(total), size=24, color="#FFFFFF", bold=True)
    ws.cell(row=row + 1, column=2).number_format = _MONEY
    ws.cell(row=row + 1, column=2).alignment = Alignment(
        horizontal="left", vertical="center", indent=1
    )
    count = f"{len(expenses):,} {'expense' if len(expenses) == 1 else 'expenses'}"
    _put(ws, row + 1, 5, count, color="#FFFFFF")
    ws.cell(row=row + 1, column=5).alignment = Alignment(
        horizontal="right", vertical="center", indent=1
    )
    ws.row_dimensions[row].height = 26
    ws.row_dimensions[row + 1].height = 42
    row += 3
    if not expenses:
        return

    by_category: dict[str, Decimal] = defaultdict(Decimal)
    by_month: dict[tuple[int, int], Decimal] = defaultdict(Decimal)
    for e in expenses:
        by_category[e.category.name if e.category else "Other"] += e.amount
        when = as_local(e.spent_at)
        by_month[(when.year, when.month)] += e.amount

    for col, label in enumerate(("Category", "Spent", "Share", ""), start=2):
        ws.cell(row=row, column=col, value=label or None)
    style_header(ws, row, range(2, 6), right=(3, 4))
    ranked = sorted(by_category.items(), key=lambda kv: -kv[1])
    top = ranked[0][1] or Decimal(1)
    for name, amount in ranked:
        row += 1
        _put(ws, row, 2, name)
        _put(ws, row, 3, float(amount), bold=True)
        _put(ws, row, 4, float(amount / total) if total else 0, color=brand.MUTED)
        _put(ws, row, 5, "█" * max(1, round(_BAR_LENGTH * float(amount / top))), size=9, color=brand.RAMP[2])
        ws.cell(row=row, column=3).number_format = _MONEY
        ws.cell(row=row, column=4).number_format = "0%"
        for col in (3, 4):
            ws.cell(row=row, column=col).alignment = Alignment(
                horizontal="right", vertical="center", indent=1
            )
        for col in range(2, 6):
            ws.cell(row=row, column=col).border = _HAIRLINE
        ws.row_dimensions[row].height = 21

    if len(by_month) > 1:
        row += 2
        ws.cell(row=row, column=2, value="Month")
        ws.cell(row=row, column=3, value="Spent")
        style_header(ws, row, range(2, 4), right=(3,))
        first = row + 1
        for (year, month), amount in sorted(by_month.items()):
            row += 1
            _put(ws, row, 2, f"{MONTH_ABBR[month - 1]} {year}")
            _put(ws, row, 3, float(amount), bold=True)
            ws.cell(row=row, column=3).number_format = _MONEY
            ws.cell(row=row, column=3).alignment = Alignment(
                horizontal="right", vertical="center", indent=1
            )
            for col in (2, 3):
                ws.cell(row=row, column=col).border = _HAIRLINE
            ws.row_dimensions[row].height = 21
        _month_chart(ws, first, row)

    ws.page_setup.paperSize = ws.PAPERSIZE_A4
    ws.page_setup.fitToHeight = 0
    ws.sheet_properties.pageSetUpPr.fitToPage = True


def _month_chart(ws: Worksheet, first: int, last: int) -> None:
    chart = BarChart()
    chart.title = "Spending by month"
    chart.legend = None
    chart.gapWidth = 60
    chart.height, chart.width = 9, max(14, (last - first + 1) * 1.15)
    chart.add_data(Reference(ws, min_col=3, min_row=first, max_row=last))
    chart.set_categories(Reference(ws, min_col=2, min_row=first, max_row=last))
    chart.series[0].graphicalProperties = GraphicalProperties(solidFill=_hex(brand.BRAND))
    chart.y_axis.majorGridlines.spPr = GraphicalProperties(
        ln=LineProperties(solidFill=_hex(brand.LINE))
    )
    chart.y_axis.number_format = "#,##0"
    # Without these, recent Excel versions hide both axes.
    chart.x_axis.delete = chart.y_axis.delete = False
    ws.add_chart(chart, "G3")


def _expenses_sheet(ws: Worksheet, expenses: list[Expense]) -> None:
    """One clean table: real dates and numbers, ready to sort, filter or import again."""
    ws.sheet_view.showGridLines = False
    headers = ["Date", "Name", "Category", "Amount (Rs)", "Note"]
    ws.append(headers)
    style_header(ws, 1, range(1, 6), right=(4,))
    body, strong, quiet = _font(), _font(bold=True), _font(color=brand.MUTED)
    left = Alignment(vertical="center", horizontal="left", indent=1)
    wrapped = Alignment(vertical="center", indent=1, wrap_text=True)
    right = Alignment(vertical="center", horizontal="right", indent=1)
    styles = (
        (quiet, left, "d mmm yyyy, h:mm AM/PM"),
        (strong, wrapped, "@"),
        (body, left, "@"),
        (strong, right, "#,##0"),
        (quiet, wrapped, "@"),
    )
    for r, e in enumerate(expenses, start=2):
        values = (
            as_local(e.spent_at).replace(tzinfo=None, second=0, microsecond=0),
            e.name,
            e.category.name if e.category else "",
            float(e.amount),
            e.description or None,
        )
        for c, (value, (font, alignment, number_format)) in enumerate(zip(values, styles), start=1):
            cell = ws.cell(row=r, column=c, value=value)
            if isinstance(value, str):
                cell.data_type = "s"
            cell.font, cell.alignment = font, alignment
            cell.number_format, cell.border = number_format, _HAIRLINE
        # Left unset for long text, so Excel sizes the row to fit it.
        if len(e.name) <= 34 and len(e.description or "") <= 42:
            ws.row_dimensions[r].height = 20

    for col, width in zip("ABCDE", (25, 36, 24, 16, 44)):
        ws.column_dimensions[col].width = width
    ws.freeze_panes = "A2"
    ws.auto_filter.ref = f"A1:E{len(expenses) + 1}"
    ws.print_title_rows = "1:1"
    ws.page_setup.paperSize = ws.PAPERSIZE_A4
    ws.page_setup.fitToHeight = 0
    ws.sheet_properties.pageSetUpPr.fitToPage = True
