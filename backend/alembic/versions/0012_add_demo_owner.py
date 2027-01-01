"""add users.demo_owner_id (the account a demo account belongs to)

Revision ID: 0012
Revises: 0011
Create Date: 2027-01-01

Additive-only: one nullable column, so existing users are untouched.
"""
from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0012"
down_revision: Union[str, None] = "0011"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Batch mode only matters on SQLite, which can't add a foreign key in place.
    with op.batch_alter_table("users") as batch:
        batch.add_column(sa.Column("demo_owner_id", sa.Uuid(), nullable=True))
        batch.create_foreign_key(
            "fk_users_demo_owner_id", "users", ["demo_owner_id"], ["id"], ondelete="CASCADE"
        )
        batch.create_index("ix_users_demo_owner_id", ["demo_owner_id"], unique=True)


def downgrade() -> None:
    # Without the column, demo accounts would look like real ones.
    op.execute("DELETE FROM users WHERE demo_owner_id IS NOT NULL")
    with op.batch_alter_table("users") as batch:
        batch.drop_index("ix_users_demo_owner_id")
        batch.drop_constraint("fk_users_demo_owner_id", type_="foreignkey")
        batch.drop_column("demo_owner_id")
