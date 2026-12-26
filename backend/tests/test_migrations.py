from datetime import datetime

from alembic import command
from alembic.autogenerate import compare_metadata
from alembic.config import Config
from alembic.migration import MigrationContext
from sqlalchemy import inspect, select

from backend.app import config, db
from backend.app.db import organizations, settings


def test_migrations_match_the_tables_in_db_py(db_path):
    """Fails if a table changed in db.py without a migration."""
    engine = db.make_engine(db_path)
    with engine.connect() as conn:
        differences = compare_metadata(MigrationContext.configure(conn), db.metadata)
    engine.dispose()
    assert differences == []


def test_migrating_twice_changes_nothing(db_path):
    engine = db.make_engine(db_path)
    before = sorted(inspect(engine).get_table_names())
    engine.dispose()
    db.migrate(db_path)
    engine = db.make_engine(db_path)
    after = sorted(inspect(engine).get_table_names())
    engine.dispose()
    assert before == after
    assert before == [
        "activities",
        "alembic_version",
        "contacts",
        "deals",
        "organizations",
        "settings",
    ]


def test_foreign_keys_are_on(engine):
    with engine.connect() as conn:
        assert conn.exec_driver_sql("PRAGMA foreign_keys").scalar() == 1


def test_a_new_database_has_the_default_theme(engine):
    with engine.connect() as conn:
        rows = conn.execute(select(settings.c.key, settings.c.value)).all()
    assert rows == [("theme", "light")]


def test_a_database_from_before_settings_upgrades_and_keeps_its_data(tmp_path):
    path = tmp_path / "old.db"
    alembic_config = Config(str(config.ROOT / "alembic.ini"))
    alembic_config.attributes["db_url"] = f"sqlite:///{path}"
    command.upgrade(alembic_config, "0001")
    engine = db.make_engine(path)
    now = datetime(2026, 12, 1, 9, 0)
    with engine.begin() as conn:
        conn.execute(
            organizations.insert().values(name="Northwind Labs", created_at=now, updated_at=now)
        )
    engine.dispose()

    db.migrate(path)

    engine = db.make_engine(path)
    with engine.connect() as conn:
        assert conn.execute(select(organizations.c.name)).scalars().all() == ["Northwind Labs"]
        assert conn.execute(select(settings.c.key, settings.c.value)).all() == [("theme", "light")]
    engine.dispose()
