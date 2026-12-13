"""add subscription category

Revision ID: 0010
Revises: 0009
Create Date: 2026-12-13
"""
from __future__ import annotations

from typing import Sequence, Union

from alembic import op

revision: str = "0010"
down_revision: Union[str, None] = "0009"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Idempotent on slug (safe if a row was added directly in the DB).
    # Slotted after Life Style (57) and before Miscellaneous (60).
    op.execute(
        """
        INSERT INTO categories (id, slug, name, icon, sort_order, is_active)
        VALUES (13, 'subscription', 'Subscription', 'subscription', 58, true)
        ON CONFLICT (slug) DO NOTHING
        """
    )


def downgrade() -> None:
    op.execute("DELETE FROM categories WHERE slug = 'subscription'")
