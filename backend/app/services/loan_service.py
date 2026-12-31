"""Loans: money lent or borrowed, and the payments that settle it (user-scoped)."""
from __future__ import annotations

import uuid
from datetime import date
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.exceptions import AppError
from app.models.loan import Loan, LoanPayment
from app.models.user import User
from app.schemas.loan import LoanCreate, LoanPaymentCreate, LoanTotals, LoanUpdate


def _check_due_date(loan_date: date, due_date: date | None) -> None:
    if due_date is not None and due_date < loan_date:
        raise AppError(
            "The due date can't be before the loan date.", code="invalid_due_date", status_code=400
        )


async def get_loan(
    db: AsyncSession, user: User, loan_id: uuid.UUID, *, lock: bool = False
) -> Loan:
    stmt = (
        select(Loan)
        .where(Loan.id == loan_id, Loan.user_id == user.id)
        .options(selectinload(Loan.payments))
        .execution_options(populate_existing=True)
    )
    if lock:  # so two simultaneous payments can't both pass the "remaining" check
        stmt = stmt.with_for_update()
    loan = await db.scalar(stmt)
    if loan is None:
        raise AppError("We couldn't find that loan.", code="not_found", status_code=404)
    return loan


async def list_loans(db: AsyncSession, user: User) -> list[Loan]:
    """Open loans first (soonest due on top), then settled ones, latest first."""
    stmt = select(Loan).where(Loan.user_id == user.id).options(selectinload(Loan.payments))
    loans = list((await db.scalars(stmt)).all())
    open_loans = [x for x in loans if x.settled_on is None]
    settled = [x for x in loans if x.settled_on is not None]
    open_loans.sort(key=lambda x: (x.due_date or date.max, x.loan_date))
    settled.sort(key=lambda x: x.settled_on, reverse=True)
    return open_loans + settled


def totals(loans: list[Loan], direction: str) -> LoanTotals:
    still_open = [x for x in loans if x.direction == direction and x.settled_on is None]
    return LoanTotals(
        remaining=sum((x.remaining for x in still_open), Decimal(0)),
        open_count=len(still_open),
        overdue_count=sum(x.is_overdue for x in still_open),
    )


async def create_loan(db: AsyncSession, user: User, data: LoanCreate) -> Loan:
    _check_due_date(data.loan_date, data.due_date)
    loan = Loan(
        user_id=user.id,
        direction=data.direction,
        person=data.person,
        amount=data.amount,
        loan_date=data.loan_date,
        due_date=data.due_date,
        note=(data.note or "").strip() or None,
    )
    db.add(loan)
    await db.flush()
    return await get_loan(db, user, loan.id)


async def update_loan(
    db: AsyncSession, user: User, loan_id: uuid.UUID, data: LoanUpdate
) -> Loan:
    loan = await get_loan(db, user, loan_id, lock=True)
    sent = data.model_fields_set

    amount = data.amount if data.amount is not None else loan.amount
    loan_date = data.loan_date or loan.loan_date
    due_date = data.due_date if "due_date" in sent else loan.due_date

    _check_due_date(loan_date, due_date)
    if amount < loan.repaid:
        raise AppError(
            f"Rs {loan.repaid:,.0f} has already been paid back, so the amount can't be less.",
            code="amount_below_repaid",
            status_code=400,
        )
    if loan.payments and loan.payments[0].paid_on < loan_date:
        raise AppError(
            "The loan date can't be after its first payment.",
            code="invalid_loan_date",
            status_code=400,
        )

    loan.amount, loan.loan_date, loan.due_date = amount, loan_date, due_date
    if data.person is not None:
        loan.person = data.person
    if "note" in sent:
        loan.note = (data.note or "").strip() or None
    await db.flush()
    return await get_loan(db, user, loan.id)


async def delete_loan(db: AsyncSession, user: User, loan_id: uuid.UUID) -> None:
    await db.delete(await get_loan(db, user, loan_id))
    await db.flush()


async def add_payment(
    db: AsyncSession, user: User, loan_id: uuid.UUID, data: LoanPaymentCreate
) -> Loan:
    loan = await get_loan(db, user, loan_id, lock=True)
    if loan.remaining <= 0:
        raise AppError("This loan is already settled.", code="already_settled", status_code=400)
    if data.amount > loan.remaining:
        raise AppError(
            f"Only Rs {loan.remaining:,.0f} is left on this loan.",
            code="payment_too_large",
            status_code=400,
        )
    if data.paid_on < loan.loan_date:
        raise AppError(
            "The payment date can't be before the loan date.",
            code="invalid_payment_date",
            status_code=400,
        )
    db.add(LoanPayment(loan_id=loan.id, amount=data.amount, paid_on=data.paid_on))
    await db.flush()
    return await get_loan(db, user, loan.id)


async def delete_payment(
    db: AsyncSession, user: User, loan_id: uuid.UUID, payment_id: uuid.UUID
) -> Loan:
    """Undo a payment; a settled loan becomes open again."""
    loan = await get_loan(db, user, loan_id, lock=True)
    payment = next((p for p in loan.payments if p.id == payment_id), None)
    if payment is None:
        raise AppError("We couldn't find that payment.", code="not_found", status_code=404)
    await db.delete(payment)
    await db.flush()
    return await get_loan(db, user, loan.id)
