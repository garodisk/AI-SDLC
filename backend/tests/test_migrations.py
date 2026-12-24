from alembic.autogenerate import compare_metadata
from alembic.migration import MigrationContext
from sqlalchemy import inspect

from backend.app import db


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
    assert (
        before == after == ["activities", "alembic_version", "contacts", "deals", "organizations"]
    )


def test_foreign_keys_are_on(engine):
    with engine.connect() as conn:
        assert conn.exec_driver_sql("PRAGMA foreign_keys").scalar() == 1
