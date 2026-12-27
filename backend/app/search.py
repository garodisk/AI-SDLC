"""Search: the organizations, contacts and deals whose names contain what was typed.

It ignores case by lower-casing both sides in SQL, and it escapes `%` and `_` (and the escape
character itself), so it matches the same way on SQLite and Postgres. Only names are searched,
and a result carries just what the search box shows.
"""

from sqlalchemy import Connection, Select, Table, case, func, select

from .db import contacts, deals, organizations
from .schemas import NAME_MAX_LENGTH

PER_KIND = 5
ESCAPE = "!"  # not a backslash, which SQLite and Postgres write differently


def _escaped(typed: str) -> str:
    return typed.replace(ESCAPE, ESCAPE * 2).replace("%", ESCAPE + "%").replace("_", ESCAPE + "_")


def _best_matches(query: Select, table: Table, typed: str) -> Select:
    """Names containing `typed`, those starting with it first, each in alphabetical order."""
    name = func.lower(table.c.name)
    contains = name.like(func.lower(f"%{_escaped(typed)}%"), escape=ESCAPE)
    starts_with = name.like(func.lower(f"{_escaped(typed)}%"), escape=ESCAPE)
    return (
        query.where(contains)
        .order_by(case((starts_with, 0), else_=1), name, table.c.id)
        .limit(PER_KIND)
    )


def _rows(conn: Connection, query: Select) -> list[dict]:
    return [dict(row._mapping) for row in conn.execute(query)]


def _organizations(conn: Connection, typed: str) -> list[dict]:
    query = select(organizations.c.id, organizations.c.name, organizations.c.industry)
    return _rows(conn, _best_matches(query, organizations, typed))


def _contacts(conn: Connection, typed: str) -> list[dict]:
    query = select(
        contacts.c.id,
        contacts.c.name,
        contacts.c.job_title,
        organizations.c.name.label("organization_name"),
    ).select_from(
        contacts.outerjoin(organizations, contacts.c.organization_id == organizations.c.id)
    )
    return _rows(conn, _best_matches(query, contacts, typed))


def _deals(conn: Connection, typed: str) -> list[dict]:
    query = select(
        deals.c.id,
        deals.c.name,
        organizations.c.name.label("organization_name"),
        deals.c.stage,
    ).select_from(deals.join(organizations, deals.c.organization_id == organizations.c.id))
    return _rows(conn, _best_matches(query, deals, typed))


def find(conn: Connection, typed: str) -> dict:
    """The matches of each kind. Spaces count as typed, but a blank search finds nothing, and
    neither does one longer than any name can be."""
    if not typed.strip() or len(typed) > NAME_MAX_LENGTH:
        return {"organizations": [], "contacts": [], "deals": []}
    return {
        "organizations": _organizations(conn, typed),
        "contacts": _contacts(conn, typed),
        "deals": _deals(conn, typed),
    }
