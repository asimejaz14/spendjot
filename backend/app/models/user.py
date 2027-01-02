from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, Uuid, true
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin, new_uuid


class User(Base, TimestampMixin):
    __tablename__ = "users"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=new_uuid)

    # Stored lowercased/normalized; uniqueness enforced at the DB level.
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    phone: Mapped[str | None] = mapped_column(String(32), unique=True, index=True, nullable=True)

    pin_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    display_name: Mapped[str | None] = mapped_column(String(120), nullable=True)

    theme: Mapped[str] = mapped_column(String(10), default="system", nullable=False)
    currency: Mapped[str] = mapped_column(String(8), default="PKR", nullable=False)

    # Weekly recap and product news. Welcome and PIN emails are always sent.
    email_updates: Mapped[bool] = mapped_column(
        Boolean, default=True, server_default=true(), nullable=False
    )

    failed_login_attempts: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    locked_until: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    # Set only on demo accounts: the real account it belongs to (see demo_service).
    demo_owner_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="CASCADE"), unique=True, index=True, nullable=True
    )

    @property
    def is_demo(self) -> bool:
        return self.demo_owner_id is not None

    expenses: Mapped[list["Expense"]] = relationship(  # noqa: F821
        back_populates="user", cascade="all, delete-orphan"
    )
