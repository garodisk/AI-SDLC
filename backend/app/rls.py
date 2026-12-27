"""Row-level security, for the tables in Supabase's public schema.

Supabase's Data API, which the publishable key can reach, can read and write every
table in the public schema unless row-level security is on. With it on and no
policies, the Data API sees nothing, and only the backend's own connection (the
database owner) gets through.

This is the one place the app sends raw SQL (`text()`): SQLAlchemy Core has no construct for
row-level security.
"""

from collections.abc import Iterable

from sqlalchemy import Connection, text


def enable(connection: Connection, tables: Iterable[str]) -> None:
    """Switch on row-level security, with no policies, for each table. Postgres only."""
    if connection.dialect.name != "postgresql":
        return
    quote = connection.dialect.identifier_preparer.quote
    for table in tables:
        connection.execute(text(f"ALTER TABLE {quote(table)} ENABLE ROW LEVEL SECURITY"))
