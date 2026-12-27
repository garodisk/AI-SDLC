"""Alembic's environment: the tables in db.py, and the database to migrate.

`db.migrate()` passes the database URL in `config.attributes`, either a SQLite file
or the Postgres URL; the alembic command line falls back to the SQLite file in
config.py.
"""

from alembic import context
from sqlalchemy import create_engine
from sqlalchemy.pool import NullPool

from backend.app import config as app_config
from backend.app.db import metadata

config = context.config
url = config.attributes.get("db_url") or f"sqlite:///{app_config.db_path()}"


def run() -> None:
    engine = create_engine(url, poolclass=NullPool)  # one connection, closed when done
    with engine.connect() as connection:
        context.configure(
            connection=connection,
            target_metadata=metadata,
            render_as_batch=True,  # SQLite can only change columns by copying the table
        )
        with context.begin_transaction():
            context.run_migrations()
    engine.dispose()


run()
