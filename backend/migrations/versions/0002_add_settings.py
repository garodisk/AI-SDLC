"""Settings: one row per stored preference, starting with the theme.

Revision ID: 0002
Revises: 0001
Create Date: 2026-12-25 14:25:19.568881
"""

from collections.abc import Sequence
from datetime import datetime

import sqlalchemy as sa
from alembic import op

revision: str = "0002"
down_revision: str | None = "0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    settings = op.create_table(
        "settings",
        sa.Column("key", sa.String(length=60), nullable=False),
        sa.Column("value", sa.String(length=60), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.PrimaryKeyConstraint("key", name=op.f("pk_settings")),
    )
    # Light is the default, so a database that upgrades looks the same as before.
    now = datetime.now().replace(microsecond=0)
    op.bulk_insert(
        settings, [{"key": "theme", "value": "light", "created_at": now, "updated_at": now}]
    )


def downgrade() -> None:
    op.drop_table("settings")
