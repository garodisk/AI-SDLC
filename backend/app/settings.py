"""Stored preferences, such as the colour theme: one row per preference."""

from sqlalchemy import Connection, select, update

from . import clock
from .db import settings
from .schemas import SettingsUpdate

DEFAULT_THEME = "light"


def read(conn: Connection) -> dict:
    """The preferences, with the default for any that has never been saved."""
    stored = dict(conn.execute(select(settings.c.key, settings.c.value)).all())
    return {"theme": stored.get("theme", DEFAULT_THEME)}


def save(conn: Connection, data: SettingsUpdate) -> None:
    """Save the preferences that are given and leave the rest."""
    if data.theme is not None:
        _put(conn, "theme", data.theme)


def _put(conn: Connection, key: str, value: str) -> None:
    now = clock.now()
    changed = conn.execute(
        update(settings).where(settings.c.key == key).values(value=value, updated_at=now)
    )
    if changed.rowcount == 0:
        conn.execute(settings.insert().values(key=key, value=value, created_at=now, updated_at=now))
