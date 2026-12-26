"""The database: its tables, connections, and migrations.

The tables here are the source the Alembic migrations are generated from. After
changing them, make a migration (see alembic.ini) so existing databases keep
their data.
"""

from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    CursorResult,
    Date,
    DateTime,
    Engine,
    ForeignKey,
    Index,
    Integer,
    MetaData,
    String,
    Table,
    Text,
    and_,
    create_engine,
    event,
    or_,
)

from . import config

metadata = MetaData(
    naming_convention={
        "ix": "ix_%(column_0_label)s",
        "uq": "uq_%(table_name)s_%(column_0_name)s",
        "ck": "ck_%(table_name)s_%(constraint_name)s",
        "fk": "fk_%(table_name)s_%(column_0_name)s_%(referred_table_name)s",
        "pk": "pk_%(table_name)s",
    }
)


def _timestamps() -> list[Column]:
    return [
        Column("created_at", DateTime, nullable=False),
        Column("updated_at", DateTime, nullable=False),
    ]


organizations = Table(
    "organizations",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("name", String(120), nullable=False),
    Column("website", String(300)),
    Column("industry", String(60)),
    Column("notes", Text),
    *_timestamps(),
)

contacts = Table(
    "contacts",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("name", String(120), nullable=False),
    Column("email", String(254)),
    Column("phone", String(60)),
    Column("job_title", String(120)),
    Column(
        "organization_id",
        Integer,
        ForeignKey("organizations.id", ondelete="SET NULL"),
        index=True,
    ),
    Column("status", String(20), nullable=False),
    *_timestamps(),
)

deals = Table(
    "deals",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("name", String(120), nullable=False),
    Column(
        "organization_id",
        Integer,
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    ),
    Column("contact_id", Integer, ForeignKey("contacts.id", ondelete="SET NULL"), index=True),
    Column("stage", String(20), nullable=False),
    Column("value", Integer, nullable=False),
    Column("probability", Integer, nullable=False),
    Column("close_date", Date, nullable=False),
    Column("position", Integer, nullable=False),
    *_timestamps(),
    Index("ix_deals_stage_position", "stage", "position"),
)

_activity_contact = Column(
    "contact_id", Integer, ForeignKey("contacts.id", ondelete="CASCADE"), index=True
)
_activity_deal = Column("deal_id", Integer, ForeignKey("deals.id", ondelete="CASCADE"), index=True)

activities = Table(
    "activities",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("type", String(20), nullable=False),
    _activity_contact,
    _activity_deal,
    Column("description", Text, nullable=False),
    Column("occurred_at", DateTime, nullable=False),
    Column("follow_up_date", Date),
    Column("done", Boolean, nullable=False, default=False),
    *_timestamps(),
    CheckConstraint(
        or_(
            and_(_activity_contact.is_not(None), _activity_deal.is_(None)),
            and_(_activity_contact.is_(None), _activity_deal.is_not(None)),
        ),
        name="one_parent",
    ),
)


settings = Table(
    "settings",
    metadata,
    Column("key", String(60), primary_key=True),
    Column("value", String(60), nullable=False),
    *_timestamps(),
)


def inserted_id(result: CursorResult) -> int:
    """The id of the row an insert just made."""
    primary_key = result.inserted_primary_key
    if primary_key is None:
        raise RuntimeError("The insert did not return a primary key")
    return primary_key[0]


def make_engine(path: Path | None = None) -> Engine:
    """An engine for the database file, with foreign keys switched on."""
    path = path or config.db_path()
    engine = create_engine(f"sqlite:///{path}", connect_args={"check_same_thread": False})

    @event.listens_for(engine, "connect")
    def _foreign_keys_on(dbapi_connection, _record):  # SQLite leaves them off by default
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

    return engine


def migrate(path: Path | None = None) -> None:
    """Bring the database file up to the latest migration, creating it if needed."""
    path = path or config.db_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    alembic_config = Config(str(config.ROOT / "alembic.ini"))
    alembic_config.attributes["db_url"] = f"sqlite:///{path}"
    command.upgrade(alembic_config, "head")
