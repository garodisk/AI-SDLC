"""Settings per person: one row for each person and preference.

The one theme row that everyone shared is dropped, not carried over: nobody has chosen
yet, so everyone starts in light.

Revision ID: 0004
Revises: 0003
Create Date: 2026-12-26 18:00:00.000000
"""

from collections.abc import Sequence
from datetime import datetime

import sqlalchemy as sa
from alembic import op

from backend.app import rls

revision: str = "0004"
down_revision: str | None = "0003"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.drop_table("settings")
    op.create_table(
        "settings",
        sa.Column("person_id", sa.String(length=64), nullable=False),
        sa.Column("key", sa.String(length=60), nullable=False),
        sa.Column("value", sa.String(length=60), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.ForeignKeyConstraint(
            ["person_id"], ["people.id"], name=op.f("fk_settings_person_id_people")
        ),
        sa.PrimaryKeyConstraint("person_id", "key", name=op.f("pk_settings")),
    )
    rls.enable(op.get_bind(), ["settings"])  # a new table starts with it off


def downgrade() -> None:
    """Back to the shape of 0002, with its one shared theme row, and every person's choice gone."""
    op.drop_table("settings")
    settings = op.create_table(
        "settings",
        sa.Column("key", sa.String(length=60), nullable=False),
        sa.Column("value", sa.String(length=60), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.PrimaryKeyConstraint("key", name=op.f("pk_settings")),
    )
    now = datetime.now().replace(microsecond=0)
    op.bulk_insert(
        settings, [{"key": "theme", "value": "light", "created_at": now, "updated_at": now}]
    )
    rls.enable(op.get_bind(), ["settings"])
