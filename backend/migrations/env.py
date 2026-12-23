"""Alembic's environment: the tables in db.py, and the database from config.py.

`db.migrate()` passes the database URL in `config.attributes`; the alembic
command line falls back to the path in config.py.
"""

from alembic import context
from sqlalchemy import create_engine

from backend.app import config as app_config
from backend.app.db import metadata

config = context.config
url = config.attributes.get("db_url") or f"sqlite:///{app_config.db_path()}"


def run() -> None:
    engine = create_engine(url)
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
