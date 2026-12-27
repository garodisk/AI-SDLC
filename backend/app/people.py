"""The people who have signed in: their names, and who added and changed each record.

The interface other modules build on:

- `name_of(email)` and `initials_of(email)` make the name and initials shown for a person from
  their email: `maya.chen@acme.com` is "Maya Chen" (MC) and `dev@acme.com` is "Dev" (D). What's
  before the "@" is cut at any "+", split into words at ".", "_" and "-", has its digits taken
  out and each word capitalised. If no word is left, the whole email is the name and its first
  character the initial. The initials are the first letters of the first and last words.
- `remember(engine, person)` adds a person to `people` the first time their token is accepted,
  and updates their email if it changed. `auth.current_person` calls it. A repeat is harmless,
  including two first requests at once.
- Writing a record: `stamp_created(person)` is the `created_by` and `updated_by` values for a new
  record and `stamp_updated(person)` the `updated_by` value for a change, to spread into the
  insert or update (`.values(**fields, **people.stamp_created(person))`). `person` is None for
  sample data, which has no author.
- Reading a record: `with_authors(query, table)` adds the emails of the people who added and
  last changed each row of `table` to a select, as `added_by_email` and `changed_by_email`
  (null for sample data), and `author_names(row)` turns those into the `added_by` and
  `changed_by` names the API returns:

      query = people.with_authors(select(organizations), organizations)
      record = dict(row._mapping)
      record.update(people.author_names(record))
"""

import re
from collections.abc import Mapping
from typing import TYPE_CHECKING, Any

from sqlalchemy import Connection, Engine, Select, Table, select
from sqlalchemy.exc import IntegrityError

from . import clock
from .db import people as people_table

if TYPE_CHECKING:
    from .auth import Person

_ADDED_BY = people_table.alias("added_by")
_CHANGED_BY = people_table.alias("changed_by")

_WORD_BREAKS = re.compile(r"[._-]+")
_DIGITS = re.compile(r"\d+")


def _words(email: str) -> list[str]:
    local_part = email.partition("@")[0].partition("+")[0]
    words = (_DIGITS.sub("", word) for word in _WORD_BREAKS.split(local_part))
    return [word.capitalize() for word in words if word]


def name_of(email: str) -> str:
    words = _words(email)
    return " ".join(words) if words else email


def initials_of(email: str) -> str:
    words = _words(email)
    if not words:
        return email[:1]
    return words[0][0] if len(words) == 1 else words[0][0] + words[-1][0]


def remember(engine: Engine, person: "Person") -> None:
    """Add the person if they're new, or update their email if it changed."""
    try:
        with engine.begin() as conn:
            _remember_once(conn, person)
    except IntegrityError:  # another request added them between our read and our insert
        with engine.begin() as conn:
            _remember_once(conn, person)


def _remember_once(conn: Connection, person: "Person") -> None:
    now = clock.now()
    stored = conn.execute(
        select(people_table.c.email).where(people_table.c.id == person.id)
    ).scalar()
    if stored is None:
        conn.execute(
            people_table.insert().values(
                id=person.id, email=person.email, created_at=now, updated_at=now
            )
        )
    elif stored != person.email:
        conn.execute(
            people_table.update()
            .where(people_table.c.id == person.id)
            .values(email=person.email, updated_at=now)
        )


def stamp_created(person: "Person | None") -> dict[str, str | None]:
    author = person.id if person else None
    return {"created_by": author, "updated_by": author}


def stamp_updated(person: "Person | None") -> dict[str, str | None]:
    return {"updated_by": person.id if person else None}


def with_authors(query: Select, record_table: Table) -> Select:
    """Add `added_by_email` and `changed_by_email` to a select that has rows of `record_table`."""
    return (
        query.add_columns(
            _ADDED_BY.c.email.label("added_by_email"),
            _CHANGED_BY.c.email.label("changed_by_email"),
        )
        .outerjoin(_ADDED_BY, record_table.c.created_by == _ADDED_BY.c.id)
        .outerjoin(_CHANGED_BY, record_table.c.updated_by == _CHANGED_BY.c.id)
    )


def author_names(row: Mapping[str, Any]) -> dict[str, str | None]:
    """`added_by` and `changed_by` for a row from `with_authors`: names, or None for sample data."""
    return {
        "added_by": _name_or_none(row["added_by_email"]),
        "changed_by": _name_or_none(row["changed_by_email"]),
    }


def _name_or_none(email: str | None) -> str | None:
    return None if email is None else name_of(email)
