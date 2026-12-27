import re
from datetime import date, datetime
from typing import cast

import pytest
from alembic import command
from alembic.autogenerate import compare_metadata
from alembic.config import Config
from alembic.migration import MigrationContext
from alembic.operations import Operations
from alembic.script import ScriptDirectory
from sqlalchemy import Connection, create_mock_engine, event, func, inspect, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.pool import QueuePool

from backend.app import config, db, rls
from backend.app.db import activities, contacts, deals, organizations, people, settings

RECORD_TABLES = (organizations, contacts, deals, activities)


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
        "people",
        "settings",
    ]


def test_a_postgres_engine_has_a_small_pool_and_does_not_connect_until_used():
    engine = db.make_engine("postgresql+psycopg://user:secret@localhost:5432/postgres")

    assert engine.dialect.name == "postgresql"
    assert isinstance(engine.pool, QueuePool)
    assert engine.pool.size() == db.POOL_SIZE
    engine.dispose()


def test_lower_folds_accented_letters_as_postgres_does(engine):
    with engine.connect() as conn:
        lowered = conn.execute(select(func.lower("ÉCOLE Ünïcode"), func.lower(None))).one()

    assert lowered == ("école ünïcode", None)


def test_lower_treats_numbers_and_bytes_as_text_like_sqlite_does(engine):
    with engine.connect() as conn:
        assert conn.exec_driver_sql("SELECT lower(12), lower(?)", (b"AbC",)).one() == ("12", "abc")


def test_lower_is_in_place_on_every_connection_the_app_makes(db_path):
    engine = db.make_engine(db_path)
    with engine.connect() as first, engine.connect() as second:
        assert first.scalar(select(func.lower("É"))) == "é"
        assert second.scalar(select(func.lower("É"))) == "é"
    engine.dispose()


def test_foreign_keys_are_on(engine):
    with engine.connect() as conn:
        assert conn.exec_driver_sql("PRAGMA foreign_keys").scalar() == 1


def test_a_new_database_has_no_saved_choices_so_everyone_starts_in_light(engine):
    with engine.connect() as conn:
        assert conn.execute(select(settings.c.key)).all() == []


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
        assert conn.execute(select(settings.c.key)).all() == []
    engine.dispose()


def upgrade_to(path, revision):
    alembic_config = Config(str(config.ROOT / "alembic.ini"))
    alembic_config.attributes["db_url"] = f"sqlite:///{path}"
    command.upgrade(alembic_config, revision)


def add(conn, table, **values) -> int:
    moment = datetime(2026, 12, 1, 9, 0)
    return db.inserted_id(
        conn.execute(table.insert().values(created_at=moment, updated_at=moment, **values))
    )


def test_a_database_from_before_people_keeps_every_row_with_no_author(tmp_path):
    path = tmp_path / "old.db"
    upgrade_to(path, "0002")
    engine = db.make_engine(path)
    with engine.begin() as conn:
        org = add(conn, organizations, name="Northwind")
        contact = add(conn, contacts, name="Maya", organization_id=org, status="lead")
        deal = add(
            conn,
            deals,
            name="Rollout",
            organization_id=org,
            contact_id=contact,
            stage="new",
            value=1,
            probability=10,
            close_date=date(2027, 1, 31),
            position=0,
        )
        add(
            conn,
            activities,
            type="call",
            deal_id=deal,
            description="Hello",
            occurred_at=datetime(2026, 12, 1, 9, 0),
            done=False,
        )
    engine.dispose()

    db.migrate(path)

    engine = db.make_engine(path)
    with engine.connect() as conn:
        for table in RECORD_TABLES:
            rows = conn.execute(select(table.c.id, table.c.created_by, table.c.updated_by)).all()
            assert len(rows) == 1, table.name
            assert rows[0][1:] == (None, None), table.name
        assert conn.execute(select(people.c.id)).all() == []
    engine.dispose()


def test_upgrading_keeps_the_rules_the_tables_had(tmp_path):
    path = tmp_path / "old.db"
    upgrade_to(path, "0002")
    db.migrate(path)
    engine = db.make_engine(path)
    now = datetime(2026, 12, 1, 9, 0)
    with engine.begin() as conn, pytest.raises(IntegrityError):  # an activity needs one parent
        conn.execute(
            activities.insert().values(
                type="note",
                description="x",
                occurred_at=now,
                done=False,
                created_at=now,
                updated_at=now,
            )
        )
    with engine.begin() as conn, pytest.raises(IntegrityError):  # an author must be a person
        conn.execute(
            organizations.insert().values(
                name="x", created_by="nobody", created_at=now, updated_at=now
            )
        )
    engine.dispose()


def test_the_people_migration_can_be_undone(db_path):
    alembic_config = Config(str(config.ROOT / "alembic.ini"))
    alembic_config.attributes["db_url"] = f"sqlite:///{db_path}"

    command.downgrade(alembic_config, "0002")

    engine = db.make_engine(db_path)
    assert "people" not in inspect(engine).get_table_names()
    columns = {column["name"] for column in inspect(engine).get_columns("organizations")}
    engine.dispose()
    assert not columns & {"created_by", "updated_by"}


def alembic_config(path) -> Config:
    alembic_config = Config(str(config.ROOT / "alembic.ini"))
    alembic_config.attributes["db_url"] = f"sqlite:///{path}"
    return alembic_config


def columns_of(path, table: str) -> list[str]:
    engine = db.make_engine(path)
    try:
        return [column["name"] for column in inspect(engine).get_columns(table)]
    finally:
        engine.dispose()


def test_upgrading_drops_the_one_shared_theme_and_keeps_everything_else(tmp_path):
    path = tmp_path / "old.db"
    upgrade_to(path, "0003")
    engine = db.make_engine(path)
    moment = datetime(2026, 12, 1, 9, 0)
    with engine.begin() as conn:
        conn.execute(
            people.insert().values(
                id="p-1", email="maya.chen@acme.com", created_at=moment, updated_at=moment
            )
        )
        add(conn, organizations, name="Northwind", created_by="p-1", updated_by="p-1")
        add(conn, organizations, name="Sample")
        conn.exec_driver_sql("UPDATE settings SET value = 'dark'")  # the shared choice
        assert conn.exec_driver_sql("SELECT key, value FROM settings").all() == [("theme", "dark")]
    engine.dispose()

    db.migrate(path)

    assert columns_of(path, "settings")[:2] == ["person_id", "key"]
    engine = db.make_engine(path)
    with engine.connect() as conn:
        assert conn.execute(select(settings.c.key)).all() == []
        assert conn.execute(select(people.c.id, people.c.email)).all() == [
            ("p-1", "maya.chen@acme.com")
        ]
        assert conn.execute(
            select(organizations.c.name, organizations.c.created_by).order_by(organizations.c.name)
        ).all() == [("Northwind", "p-1"), ("Sample", None)]
    engine.dispose()


def test_a_persons_settings_are_one_row_for_each_preference_and_need_a_person(db_path):
    engine = db.make_engine(db_path)
    moment = datetime(2026, 12, 1, 9, 0)

    def save(conn, person_id, key="theme"):
        conn.execute(
            settings.insert().values(
                person_id=person_id, key=key, value="dark", created_at=moment, updated_at=moment
            )
        )

    with engine.begin() as conn:
        for person_id in ("p-1", "p-2"):
            conn.execute(
                people.insert().values(
                    id=person_id,
                    email=f"{person_id}@acme.com",
                    created_at=moment,
                    updated_at=moment,
                )
            )
        save(conn, "p-1")
        save(conn, "p-2")  # the same preference for someone else is fine
        save(conn, "p-1", key="density")  # and another preference for the same person
    with pytest.raises(IntegrityError), engine.begin() as conn:
        save(conn, "p-1")  # but not the same preference twice
    with pytest.raises(IntegrityError), engine.begin() as conn:
        save(conn, "nobody")
    engine.dispose()


def test_the_settings_migration_can_be_undone_and_done_again(db_path):
    engine = db.make_engine(db_path)
    with engine.begin() as conn:
        add(conn, organizations, name="Northwind")
        conn.execute(
            people.insert().values(
                id="p-1", email="a@b.co", created_at=datetime.now(), updated_at=datetime.now()
            )
        )
        add(conn, settings, person_id="p-1", key="theme", value="dark")
    engine.dispose()

    command.downgrade(alembic_config(db_path), "0003")

    assert columns_of(db_path, "settings") == ["key", "value", "created_at", "updated_at"]
    engine = db.make_engine(db_path)
    with engine.connect() as conn:  # back to 0002's one shared row, in light
        assert conn.exec_driver_sql("SELECT key, value FROM settings").all() == [("theme", "light")]
        assert conn.execute(select(organizations.c.name)).scalars().all() == ["Northwind"]
    engine.dispose()

    command.upgrade(alembic_config(db_path), "head")

    assert columns_of(db_path, "settings")[:2] == ["person_id", "key"]
    engine = db.make_engine(db_path)
    with engine.connect() as conn:
        assert conn.execute(select(settings.c.key)).all() == []
        assert conn.execute(select(organizations.c.name)).scalars().all() == ["Northwind"]
        assert compare_metadata(MigrationContext.configure(conn), db.metadata) == []
    engine.dispose()


# ---------- row-level security ----------


def postgres_stand_in():
    """A connection with Postgres's dialect that runs nothing and writes down the SQL."""
    sql: list[str] = []
    stand_in = create_mock_engine(
        "postgresql+psycopg://",
        lambda statement, *_: sql.append(str(statement.compile(dialect=stand_in.dialect))),
    )
    return cast(Connection, stand_in), sql


def test_row_level_security_is_one_statement_for_each_table_on_postgres():
    connection, sql = postgres_stand_in()

    rls.enable(connection, ["organizations", "people"])

    assert sql == [
        "ALTER TABLE organizations ENABLE ROW LEVEL SECURITY",
        "ALTER TABLE people ENABLE ROW LEVEL SECURITY",
    ]


def test_row_level_security_quotes_a_table_name_that_needs_it():
    connection, sql = postgres_stand_in()

    rls.enable(connection, ["user", "Odd Name"])

    assert sql == [
        'ALTER TABLE "user" ENABLE ROW LEVEL SECURITY',
        'ALTER TABLE "Odd Name" ENABLE ROW LEVEL SECURITY',
    ]


def test_row_level_security_does_nothing_on_sqlite(engine):
    sql: list[str] = []
    event.listen(
        engine, "before_cursor_execute", lambda _c, _cur, statement, *_: sql.append(statement)
    )

    with engine.connect() as conn:
        rls.enable(conn, ["organizations", "people"])

    assert sql == []


def postgres_sql(revision: str, direction: str) -> list[str]:
    """What a migration would send to Postgres, written down by the stand-in."""
    connection, sql = postgres_stand_in()
    script = ScriptDirectory.from_config(Config(str(config.ROOT / "alembic.ini")))
    migration = script.get_revision(revision).module
    with Operations.context(MigrationContext.configure(connection=connection)):
        getattr(migration, direction)()
    return sql


def test_the_new_settings_table_gets_row_level_security_on_postgres():
    assert "ALTER TABLE settings ENABLE ROW LEVEL SECURITY" in postgres_sql("0004", "upgrade")


def test_the_old_settings_table_that_a_downgrade_makes_gets_it_too():
    assert "ALTER TABLE settings ENABLE ROW LEVEL SECURITY" in postgres_sql("0004", "downgrade")


def all_migrations_on_postgres() -> list[str]:
    """What every migration, oldest first, would send to Postgres, written down by the stand-in."""
    connection, sql = postgres_stand_in()
    script = ScriptDirectory.from_config(Config(str(config.ROOT / "alembic.ini")))
    with Operations.context(MigrationContext.configure(connection=connection)):
        for revision in reversed(list(script.walk_revisions())):  # newest first, as walked
            revision.module.upgrade()
    return sql


def row_level_security_after(
    statements: list[str], existing: tuple[str, ...] = ()
) -> dict[str, bool]:
    """Follow the statements and say, for each table left standing, whether security is on.

    A table made (or made again after a drop) starts with it off, as it does in Postgres.
    `existing` are tables that were there before the first statement.
    """
    state = dict.fromkeys(existing, False)
    for statement in statements:
        if made := re.match(r'\s*CREATE TABLE "?(\w[\w ]*)"? \(', statement):
            state[made[1]] = False
        elif dropped := re.match(r'\s*DROP TABLE "?(\w[\w ]*)"?\s*$', statement):
            del state[dropped[1]]
        elif secured := re.match(
            r'\s*ALTER TABLE "?(\w[\w ]*)"? ENABLE ROW LEVEL SECURITY', statement
        ):
            state[secured[1]] = True
    return state


def tables_left_open(statements: list[str], models: set[str], existing: tuple[str, ...] = ()):
    """The tables in `models` (and `existing`) that the statements leave without security."""
    secured = row_level_security_after(statements, existing)
    return {table for table in {*models, *existing} if not secured.get(table)}


def test_every_table_the_models_define_has_row_level_security_once_all_migrations_have_run():
    # alembic_version is made by Alembic itself, before the first migration, and 0003 covers it.
    left_open = tables_left_open(
        all_migrations_on_postgres(), set(db.metadata.tables), existing=("alembic_version",)
    )

    assert left_open == set()


MAKE_NOTES = "CREATE TABLE notes (\n\tid INTEGER NOT NULL\n)"
SECURE_NOTES = "ALTER TABLE notes ENABLE ROW LEVEL SECURITY"


def test_a_table_the_models_have_and_no_migration_makes_is_caught():
    assert tables_left_open([], {"notes"}) == {"notes"}


def test_a_table_made_without_row_level_security_is_caught():
    assert tables_left_open([MAKE_NOTES], {"notes"}) == {"notes"}
    assert tables_left_open([MAKE_NOTES, SECURE_NOTES], {"notes"}) == set()


def test_a_table_dropped_and_made_again_is_caught_until_security_is_switched_on_again():
    remade = [MAKE_NOTES, SECURE_NOTES, "DROP TABLE notes", MAKE_NOTES]

    assert tables_left_open(remade, {"notes"}) == {"notes"}
    assert tables_left_open([*remade, SECURE_NOTES], {"notes"}) == set()


def test_a_table_that_was_there_before_the_migrations_is_caught_unless_one_secures_it():
    assert tables_left_open([], set(), existing=("alembic_version",)) == {"alembic_version"}
