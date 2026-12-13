"""add gym and life style categories

Revision ID: 0009
Revises: 0008
Create Date: 2026-12-13
"""
from __future__ import annotations

from typing import Sequence, Union

from alembic import op

revision: str = "0009"
down_revision: Union[str, None] = "0008"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Idempotent on slug (safe if a row was added directly in the DB).
    # Slotted after Pets (55) and before Miscellaneous (60) so Misc stays last.
    op.execute(
        """
        INSERT INTO categories (id, slug, name, icon, sort_order, is_active)
        VALUES
            (11, 'gym', 'Gym', 'gym', 56, true),
            (12, 'lifestyle', 'Life Style', 'lifestyle', 57, true)
        ON CONFLICT (slug) DO NOTHING
        """
    )


def downgrade() -> None:
    op.execute("DELETE FROM categories WHERE slug IN ('gym', 'lifestyle')")
