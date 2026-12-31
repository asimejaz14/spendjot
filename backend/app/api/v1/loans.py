from __future__ import annotations

import uuid

from fastapi import APIRouter, Response, status

from app.api.deps import CurrentUser, DbSession
from app.schemas.loan import LoanCreate, LoanListOut, LoanOut, LoanPaymentCreate, LoanUpdate
from app.services import loan_service

router = APIRouter(prefix="/loans", tags=["loans"])


@router.get("", response_model=LoanListOut)
async def list_loans(db: DbSession, current_user: CurrentUser) -> LoanListOut:
    loans = await loan_service.list_loans(db, current_user)
    return LoanListOut(
        items=[LoanOut.model_validate(x) for x in loans],
        lent=loan_service.totals(loans, "lent"),
        borrowed=loan_service.totals(loans, "borrowed"),
    )


@router.post("", response_model=LoanOut, status_code=status.HTTP_201_CREATED)
async def create_loan(payload: LoanCreate, db: DbSession, current_user: CurrentUser) -> LoanOut:
    return LoanOut.model_validate(await loan_service.create_loan(db, current_user, payload))


@router.patch("/{loan_id}", response_model=LoanOut)
async def update_loan(
    loan_id: uuid.UUID, payload: LoanUpdate, db: DbSession, current_user: CurrentUser
) -> LoanOut:
    return LoanOut.model_validate(
        await loan_service.update_loan(db, current_user, loan_id, payload)
    )


@router.delete("/{loan_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_loan(loan_id: uuid.UUID, db: DbSession, current_user: CurrentUser) -> Response:
    await loan_service.delete_loan(db, current_user, loan_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post(
    "/{loan_id}/payments", response_model=LoanOut, status_code=status.HTTP_201_CREATED
)
async def add_payment(
    loan_id: uuid.UUID, payload: LoanPaymentCreate, db: DbSession, current_user: CurrentUser
) -> LoanOut:
    return LoanOut.model_validate(
        await loan_service.add_payment(db, current_user, loan_id, payload)
    )


@router.delete("/{loan_id}/payments/{payment_id}", response_model=LoanOut)
async def delete_payment(
    loan_id: uuid.UUID, payment_id: uuid.UUID, db: DbSession, current_user: CurrentUser
) -> LoanOut:
    return LoanOut.model_validate(
        await loan_service.delete_payment(db, current_user, loan_id, payment_id)
    )
