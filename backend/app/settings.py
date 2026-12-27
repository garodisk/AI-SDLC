"""A person's stored preferences, such as the colour theme: one row per person and preference.

Every function takes the person's id and touches only that person's rows. A person who
hasn't chosen has no row and gets the default.
"""

from sqlalchemy import Connection, select, update
from sqlalchemy.exc import IntegrityError

from . import clock
from .db import settings
from .schemas import SettingsUpdate

DEFAULT_THEME = "light"


def read(conn: Connection, person_id: str) -> dict:
    """The person's preferences, with the default for any they have never saved."""
    stored = dict(
        conn.execute(
            select(settings.c.key, settings.c.value).where(settings.c.person_id == person_id)
        ).all()
    )
    return {"theme": stored.get("theme", DEFAULT_THEME)}


def save(conn: Connection, person_id: str, data: SettingsUpdate) -> None:
    """Save the preferences that are given and leave the rest."""
    if data.theme is not None:
        _put(conn, person_id, "theme", data.theme)


def _put(conn: Connection, person_id: str, key: str, value: str) -> None:
    if _update(conn, person_id, key, value):
        return
    now = clock.now()
    row = {"person_id": person_id, "key": key, "value": value, "created_at": now, "updated_at": now}
    try:
        with (
            conn.begin_nested()
        ):  # so a failed insert doesn't end the whole transaction on Postgres
            conn.execute(settings.insert().values(**row))
    except IntegrityError:
        # Another request of theirs saved this first, so change that row. If there is none,
        # the error was something else, such as an unknown person, and it stands.
        if not _update(conn, person_id, key, value):
            raise


def _update(conn: Connection, person_id: str, key: str, value: str) -> bool:
    changed = conn.execute(
        update(settings)
        .where(settings.c.person_id == person_id, settings.c.key == key)
        .values(value=value, updated_at=clock.now())
    )
    return changed.rowcount > 0
