"""Organizations: reads and writes."""

from sqlalchemy import Connection, Row, delete, func, select, update

from . import clock, contacts, db, deals, errors, people, stages
from .auth import Person
from .db import activities, organizations
from .db import contacts as contacts_table
from .db import deals as deals_table
from .schemas import OrganizationIn


def _open_deals_of_row():
    return (deals_table.c.organization_id == organizations.c.id) & deals_table.c.stage.in_(
        stages.OPEN_STAGES
    )


def rows(conn: Connection) -> list[dict]:
    """Every organization, with its contact count, open deal count and open value."""
    contact_count = (
        select(func.count())
        .where(contacts_table.c.organization_id == organizations.c.id)
        .scalar_subquery()
    )
    open_deal_count = select(func.count()).where(_open_deals_of_row()).scalar_subquery()
    open_value = (
        select(func.coalesce(func.sum(deals_table.c.value), 0))
        .where(_open_deals_of_row())
        .scalar_subquery()
    )
    query = people.with_authors(
        select(
            organizations,
            contact_count.label("contact_count"),
            open_deal_count.label("open_deal_count"),
            open_value.label("open_value"),
        ),
        organizations,
    ).order_by(func.lower(organizations.c.name), organizations.c.id)
    return [_to_dict(row) for row in conn.execute(query)]


def _to_dict(row: Row) -> dict:
    organization = dict(row._mapping)
    organization.update(people.author_names(organization))
    return organization


def _raw(conn: Connection, organization_id: int) -> Row:
    row = conn.execute(select(organizations).where(organizations.c.id == organization_id)).first()
    if row is None:
        raise errors.NotFound("That organization doesn't exist.")
    return row


def get(conn: Connection, organization_id: int) -> dict:
    query = people.with_authors(select(organizations), organizations).where(
        organizations.c.id == organization_id
    )
    row = conn.execute(query).first()
    if row is None:
        raise errors.NotFound("That organization doesn't exist.")
    return _to_dict(row)


def detail(conn: Connection, organization_id: int) -> dict:
    return {
        **get(conn, organization_id),
        "contacts": contacts.rows(conn, contacts_table.c.organization_id == organization_id),
        "deals": deals.open_first(conn, deals_table.c.organization_id == organization_id),
    }


def _values(data: OrganizationIn) -> dict:
    return {
        "name": data.name,
        "website": data.website,
        "industry": data.industry,
        "notes": data.notes,
    }


def create(conn: Connection, data: OrganizationIn, person: Person | None) -> int:
    now = clock.now()
    result = conn.execute(
        organizations.insert().values(
            **_values(data), **people.stamp_created(person), created_at=now, updated_at=now
        )
    )
    return db.inserted_id(result)


def edit(
    conn: Connection, organization_id: int, data: OrganizationIn, person: Person | None
) -> None:
    _raw(conn, organization_id)
    conn.execute(
        update(organizations)
        .where(organizations.c.id == organization_id)
        .values(**_values(data), **people.stamp_updated(person), updated_at=clock.now())
    )


def delete_impact(conn: Connection, organization_id: int) -> dict:
    _raw(conn, organization_id)
    its_deals = select(deals_table.c.id).where(deals_table.c.organization_id == organization_id)
    return {
        "contacts": conn.execute(
            select(func.count()).where(contacts_table.c.organization_id == organization_id)
        ).scalar_one(),
        "deals": conn.execute(
            select(func.count()).where(deals_table.c.organization_id == organization_id)
        ).scalar_one(),
        "activities": conn.execute(
            select(func.count()).where(activities.c.deal_id.in_(its_deals))
        ).scalar_one(),
    }


def remove(conn: Connection, organization_id: int) -> None:
    """Its contacts stay with no organization (SET NULL); its deals and their activities go (CASCADE)."""
    _raw(conn, organization_id)
    conn.execute(delete(organizations).where(organizations.c.id == organization_id))
