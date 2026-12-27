"""The database: its tables, connections, and migrations.

The tables here are the source the Alembic migrations are generated from. After
changing them, make a migration (see alembic.ini) so existing databases keep
their data.

A database is named by a *target*: the Postgres URL from `config.load()`, or a
SQLite file (a `Path`) in test mode and in the tests.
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
    inspect,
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


PERSON_ID_LENGTH = 64


def _timestamps() -> list[Column]:
    return [
        Column("created_at", DateTime, nullable=False),
        Column("updated_at", DateTime, nullable=False),
    ]


def _authors() -> list[Column]:
    """Who added and who last changed a record. Null for the sample data."""
    return [
        Column("created_by", String(PERSON_ID_LENGTH), ForeignKey("people.id")),
        Column("updated_by", String(PERSON_ID_LENGTH), ForeignKey("people.id")),
    ]


# Supabase's user id. A row is added the first time that person's token is accepted.
people = Table(
    "people",
    metadata,
    Column("id", String(PERSON_ID_LENGTH), primary_key=True),
    Column("email", String(254), nullable=False),
    *_timestamps(),
)

organizations = Table(
    "organizations",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("name", String(120), nullable=False),
    Column("website", String(300)),
    Column("industry", String(60)),
    Column("notes", Text),
    *_authors(),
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
    *_authors(),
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
    *_authors(),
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
    *_authors(),
    *_timestamps(),
    CheckConstraint(
        or_(
            and_(_activity_contact.is_not(None), _activity_deal.is_(None)),
            and_(_activity_contact.is_(None), _activity_deal.is_not(None)),
        ),
        name="one_parent",
    ),
)


# One row for each preference a person has chosen. Someone who hasn't chosen has no row.
settings = Table(
    "settings",
    metadata,
    Column("person_id", String(PERSON_ID_LENGTH), ForeignKey("people.id"), primary_key=True),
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


Target = Path | str

# A small pool, since Supabase's pooler allows few connections to a free project.
POOL_SIZE = 3
POOL_OVERFLOW = 2
CONNECT_TIMEOUT_SECONDS = 10


def _url(target: Target) -> str:
    """The SQLAlchemy URL for a target: a URL stays as it is, a file becomes a SQLite URL."""
    if isinstance(target, str) and "://" in target:
        return target
    return f"sqlite:///{target}"


def _is_sqlite(target: Target) -> bool:
    return _url(target).startswith("sqlite:")


def make_engine(target: Target | None = None) -> Engine:
    """An engine for the target. SQLite gets foreign keys switched on, Postgres a small pool."""
    target = target or config.db_path()
    if not _is_sqlite(target):
        return create_engine(
            _url(target),
            pool_size=POOL_SIZE,
            max_overflow=POOL_OVERFLOW,
            pool_pre_ping=True,  # the pooler closes idle connections
            connect_args={"connect_timeout": CONNECT_TIMEOUT_SECONDS},
        )
    engine = create_engine(_url(target), connect_args={"check_same_thread": False})
    event.listen(engine, "connect", _prepare_sqlite_connection)
    return engine


def python_lower(value: object) -> str | None:
    """SQLite's `lower` only folds ASCII, so "ÉCOLE" wouldn't match "école" as it does on Postgres.

    This one folds every letter. Like SQLite's, it turns other values into text first, and
    keeps NULL as NULL.
    """
    if value is None:
        return None
    if isinstance(value, bytes):
        value = value.decode("utf-8", errors="replace")
    return str(value).lower()


def _prepare_sqlite_connection(dbapi_connection, _record) -> None:
    dbapi_connection.create_function("lower", 1, python_lower, deterministic=True)
    cursor = dbapi_connection.cursor()
    cursor.execute("PRAGMA foreign_keys=ON")  # SQLite leaves them off by default
    cursor.close()


def is_new(target: Target | None = None) -> bool:
    """Whether the migrations have never run on the target. Ask before `migrate`."""
    target = target or config.db_path()
    if isinstance(target, Path) and not target.exists():
        return True
    engine = make_engine(target)
    try:
        return not inspect(engine).has_table("alembic_version")
    finally:
        engine.dispose()


def migrate(target: Target | None = None) -> None:
    """Bring the database up to the latest migration, creating a SQLite file if needed."""
    target = target or config.db_path()
    if isinstance(target, Path):
        target.parent.mkdir(parents=True, exist_ok=True)
    alembic_config = Config(str(config.ROOT / "alembic.ini"))
    alembic_config.attributes["db_url"] = _url(target)
    command.upgrade(alembic_config, "head")
