"""Contacts: reads and writes."""

from sqlalchemy import Connection, Row, delete, func, select, update

from . import activities, clock, db, deals, errors, people
from .auth import Person
from .db import activities as activities_table
from .db import contacts, organizations
from .db import deals as deals_table
from .schemas import ContactIn


def _select():
    return people.with_authors(
        select(contacts, organizations.c.name.label("organization_name")).select_from(
            contacts.outerjoin(organizations, contacts.c.organization_id == organizations.c.id)
        ),
        contacts,
    )


def _to_dict(row: Row) -> dict:
    contact = dict(row._mapping)
    contact.update(people.author_names(contact))
    return contact


def rows(conn: Connection, *where) -> list[dict]:
    query = _select().where(*where).order_by(func.lower(contacts.c.name), contacts.c.id)
    return [_to_dict(row) for row in conn.execute(query)]


def filtered(conn: Connection, status: str | None = None) -> list[dict]:
    return rows(conn, contacts.c.status == status) if status else rows(conn)


def _raw(conn: Connection, contact_id: int) -> Row:
    row = conn.execute(select(contacts).where(contacts.c.id == contact_id)).first()
    if row is None:
        raise errors.NotFound("That contact doesn't exist.")
    return row


def get(conn: Connection, contact_id: int) -> dict:
    found = rows(conn, contacts.c.id == contact_id)
    if not found:
        raise errors.NotFound("That contact doesn't exist.")
    return found[0]


def detail(conn: Connection, contact_id: int) -> dict:
    return {
        **get(conn, contact_id),
        "deals": deals.open_first(conn, deals_table.c.contact_id == contact_id),
        "timeline": activities.contact_timeline(conn, contact_id),
    }


def _check_organization(conn: Connection, organization_id: int | None) -> None:
    if organization_id is None:
        return
    found = conn.execute(
        select(organizations.c.id).where(organizations.c.id == organization_id)
    ).first()
    if found is None:
        raise errors.Invalid("Choose an organization that exists.")


def _values(data: ContactIn) -> dict:
    return {
        "name": data.name,
        "email": data.email,
        "phone": data.phone,
        "job_title": data.job_title,
        "organization_id": data.organization_id,
        "status": data.status,
    }


def create(conn: Connection, data: ContactIn, person: Person | None) -> int:
    _check_organization(conn, data.organization_id)
    now = clock.now()
    result = conn.execute(
        contacts.insert().values(
            **_values(data), **people.stamp_created(person), created_at=now, updated_at=now
        )
    )
    return db.inserted_id(result)


def edit(conn: Connection, contact_id: int, data: ContactIn, person: Person | None) -> None:
    """Existing deals keep this contact even if they move to another organization."""
    _raw(conn, contact_id)
    _check_organization(conn, data.organization_id)
    conn.execute(
        update(contacts)
        .where(contacts.c.id == contact_id)
        .values(**_values(data), **people.stamp_updated(person), updated_at=clock.now())
    )


def delete_impact(conn: Connection, contact_id: int) -> dict:
    _raw(conn, contact_id)
    return {
        "activities": conn.execute(
            select(func.count()).where(activities_table.c.contact_id == contact_id)
        ).scalar_one(),
        "deals": conn.execute(
            select(func.count()).where(deals_table.c.contact_id == contact_id)
        ).scalar_one(),
    }


def remove(conn: Connection, contact_id: int) -> None:
    """Their activities go (CASCADE); their deals stay, with no main contact (SET NULL)."""
    _raw(conn, contact_id)
    conn.execute(delete(contacts).where(contacts.c.id == contact_id))
