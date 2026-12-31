from __future__ import annotations

import uuid
from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import CheckConstraint, Date, DateTime, ForeignKey, Numeric, String, Text, Uuid
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.timeutils import now_local
from app.db.base import Base, TimestampMixin, new_uuid, utcnow


class Loan(Base, TimestampMixin):
    """Money lent to someone ("lent") or borrowed from someone ("borrowed").

    Kept apart from expenses on purpose: lending isn't spending, so loans never
    touch monthly totals or budgets. What's left to pay is always derived from
    `payments`, never stored, so the two can't drift apart.
    """

    __tablename__ = "loans"
    __table_args__ = (
        CheckConstraint("direction IN ('lent', 'borrowed')", name="ck_loans_direction"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=new_uuid)
    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    direction: Mapped[str] = mapped_column(String(10), nullable=False)
    person: Mapped[str] = mapped_column(String(120), nullable=False)
    amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    # Calendar dates, not instants: no timezone can shift them.
    loan_date: Mapped[date] = mapped_column(Date, nullable=False)
    due_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    note: Mapped[str | None] = mapped_column(Text, nullable=True)

    payments: Mapped[list["LoanPayment"]] = relationship(
        cascade="all, delete-orphan",
        order_by="LoanPayment.paid_on, LoanPayment.created_at",
    )

    @property
    def repaid(self) -> Decimal:
        return sum((p.amount for p in self.payments), Decimal(0))

    @property
    def remaining(self) -> Decimal:
        return self.amount - self.repaid

    @property
    def settled_on(self) -> date | None:
        """Date of the final payment once nothing is left, else None."""
        return self.payments[-1].paid_on if self.payments and self.remaining <= 0 else None

    @property
    def is_overdue(self) -> bool:
        return (
            self.due_date is not None
            and self.remaining > 0
            and self.due_date < now_local().date()
        )


class LoanPayment(Base):
    """One repayment, full or partial, against a loan."""

    __tablename__ = "loan_payments"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=new_uuid)
    loan_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("loans.id", ondelete="CASCADE"), index=True, nullable=False
    )
    amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    paid_on: Mapped[date] = mapped_column(Date, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
