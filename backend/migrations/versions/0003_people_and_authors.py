"""People, who added and last changed each record, and row-level security.

Revision ID: 0003
Revises: 0002
Create Date: 2026-12-26 16:30:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

from backend.app import rls

revision: str = "0003"
down_revision: str | None = "0002"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

RECORD_TABLES = ("organizations", "contacts", "deals", "activities")
AUTHOR_COLUMNS = ("created_by", "updated_by")
# alembic_version is in the public schema too, so Supabase's Data API could reach it.
ALL_TABLES = (*RECORD_TABLES, "settings", "people", "alembic_version")


def _foreign_key_name(table: str, column: str) -> str:
    return op.f(f"fk_{table}_{column}_people")


def upgrade() -> None:
    op.create_table(
        "people",
        sa.Column("id", sa.String(length=64), nullable=False),
        sa.Column("email", sa.String(length=254), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_people")),
    )
    for table in RECORD_TABLES:
        with op.batch_alter_table(table) as batch:
            for column in AUTHOR_COLUMNS:
                batch.add_column(sa.Column(column, sa.String(length=64), nullable=True))
                batch.create_foreign_key(
                    _foreign_key_name(table, column), "people", [column], ["id"]
                )
    rls.enable(op.get_bind(), ALL_TABLES)


def downgrade() -> None:
    for table in RECORD_TABLES:
        with op.batch_alter_table(table) as batch:
            for column in AUTHOR_COLUMNS:
                batch.drop_constraint(_foreign_key_name(table, column), type_="foreignkey")
                batch.drop_column(column)
    op.drop_table("people")
