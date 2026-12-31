from __future__ import annotations

import uuid
from datetime import date
from decimal import Decimal
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

from app.schemas.common import Money

Direction = Literal["lent", "borrowed"]
PersonName = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)
]
Amount = Annotated[Decimal, Field(gt=0, max_digits=12, decimal_places=2)]


class LoanCreate(BaseModel):
    direction: Direction
    person: PersonName
    amount: Amount
    loan_date: date
    due_date: date | None = None
    note: str | None = Field(default=None, max_length=2000)


class LoanUpdate(BaseModel):
    """Only fields that are sent change; an explicit null clears due_date / note."""

    person: PersonName | None = None
    amount: Amount | None = None
    loan_date: date | None = None
    due_date: date | None = None
    note: str | None = Field(default=None, max_length=2000)


class LoanPaymentCreate(BaseModel):
    amount: Amount
    paid_on: date


class LoanPaymentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    amount: Money
    paid_on: date


class LoanOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    direction: Direction
    person: str
    amount: Money
    loan_date: date
    due_date: date | None
    note: str | None
    repaid: Money
    remaining: Money
    settled_on: date | None
    is_overdue: bool
    payments: list[LoanPaymentOut]


class LoanTotals(BaseModel):
    """What's still open in one direction."""

    remaining: Money
    open_count: int
    overdue_count: int


class LoanListOut(BaseModel):
    items: list[LoanOut]
    lent: LoanTotals
    borrowed: LoanTotals
