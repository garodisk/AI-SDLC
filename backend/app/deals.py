"""Deals: reads and writes.

A stage change, from an edit or a pipeline move, goes through
`stages.change_stage`, and the card's place in its column through `pipeline.place`.
"""

from sqlalchemy import Connection, Row, case, delete, func, select, update

from . import activities, clock, db, errors, people, pipeline, stages
from .auth import Person
from .db import activities as activities_table
from .db import contacts, deals, organizations
from .schemas import DealIn


def _select():
    return people.with_authors(
        select(
            deals,
            organizations.c.name.label("organization_name"),
            contacts.c.name.label("contact_name"),
        ).select_from(
            deals.join(organizations, deals.c.organization_id == organizations.c.id).outerjoin(
                contacts, deals.c.contact_id == contacts.c.id
            )
        ),
        deals,
    )


def _to_dict(row: Row) -> dict:
    deal = dict(row._mapping)
    deal.update(people.author_names(deal))
    deal["expected_revenue"] = deal["value"] * deal["probability"] / 100
    deal["is_late"] = stages.is_late(deal["stage"], deal["close_date"])
    return deal


def rows(conn: Connection, *where, order_by=None) -> list[dict]:
    """Deals with their organization and contact names, filtered by `where`."""
    query = _select().where(*where).order_by(*(order_by or (deals.c.close_date, deals.c.id)))
    return [_to_dict(row) for row in conn.execute(query)]


def filtered(conn: Connection, which: str = "open") -> list[dict]:
    if which == "open":
        return rows(conn, deals.c.stage.in_(stages.OPEN_STAGES))
    if which in stages.CLOSED_STAGES:
        return rows(conn, deals.c.stage == which)
    return rows(conn)


def open_first(conn: Connection, *where) -> list[dict]:
    """Open deals first, then closed ones, each soonest close date first."""
    closed_last = case((deals.c.stage.in_(stages.OPEN_STAGES), 0), else_=1)
    return rows(conn, *where, order_by=(closed_last, deals.c.close_date, deals.c.id))


def raw(conn: Connection, deal_id: int) -> Row:
    row = conn.execute(select(deals).where(deals.c.id == deal_id)).first()
    if row is None:
        raise errors.NotFound("That deal doesn't exist.")
    return row


def get(conn: Connection, deal_id: int) -> dict:
    found = rows(conn, deals.c.id == deal_id)
    if not found:
        raise errors.NotFound("That deal doesn't exist.")
    return found[0]


def detail(conn: Connection, deal_id: int) -> dict:
    return {**get(conn, deal_id), "timeline": activities.deal_timeline(conn, deal_id)}


def _check_links(
    conn: Connection, organization_id: int, contact_id: int | None, old: Row | None = None
) -> None:
    """The organization must exist, and a newly chosen main contact must work there.

    A deal keeps its main contact if they later move to another organization
    (concern 8), so an edit that leaves the organization and contact as they
    were doesn't check where the contact works now.
    """
    org = conn.execute(
        select(organizations.c.id).where(organizations.c.id == organization_id)
    ).first()
    if org is None:
        raise errors.Invalid("Choose an organization that exists.")
    if contact_id is None:
        return
    contact = conn.execute(
        select(contacts.c.organization_id).where(contacts.c.id == contact_id)
    ).first()
    if contact is None:
        raise errors.Invalid("Choose a main contact that exists.")
    kept = (
        old is not None and old.contact_id == contact_id and old.organization_id == organization_id
    )
    if contact.organization_id != organization_id and not kept:
        raise errors.Invalid("The main contact must work at the deal's organization.")


def create(conn: Connection, data: DealIn, person: Person | None) -> int:
    """A new deal goes to the top of its stage's column."""
    _check_links(conn, data.organization_id, data.contact_id)
    now = clock.now()
    conn.execute(
        update(deals).where(deals.c.stage == data.stage).values(position=deals.c.position + 1)
    )
    result = conn.execute(
        deals.insert().values(
            name=data.name,
            organization_id=data.organization_id,
            contact_id=data.contact_id,
            stage=data.stage,
            value=data.value,
            probability=stages.probability_for(data.stage, data.probability),
            close_date=data.close_date,
            position=0,
            **people.stamp_created(person),
            created_at=now,
            updated_at=now,
        )
    )
    if data.stage == "won" and data.contact_id is not None:
        conn.execute(
            update(contacts)
            .where(contacts.c.id == data.contact_id, contacts.c.status != "customer")
            .values(status="customer", **people.stamp_updated(person), updated_at=now)
        )
    return db.inserted_id(result)


def edit(conn: Connection, deal_id: int, data: DealIn, person: Person | None) -> None:
    """Save an edit. A probability is kept only if the request includes one."""
    old = raw(conn, deal_id)
    _check_links(conn, data.organization_id, data.contact_id, old)
    values = {
        "name": data.name,
        "organization_id": data.organization_id,
        "contact_id": data.contact_id,
        "value": data.value,
        "close_date": data.close_date,
        **people.stamp_updated(person),
        "updated_at": clock.now(),
    }
    stage_changes = data.stage != old.stage
    if not stage_changes and data.probability is not None:
        values["probability"] = stages.probability_for(old.stage, data.probability)
    conn.execute(update(deals).where(deals.c.id == deal_id).values(**values))

    if stage_changes:
        pipeline.place(conn, deal_id, old.stage, data.stage, 0)
        stages.change_stage(
            conn, raw(conn, deal_id), data.stage, person, probability=data.probability
        )


def delete_impact(conn: Connection, deal_id: int) -> dict:
    raw(conn, deal_id)
    count = conn.execute(
        select(func.count()).where(activities_table.c.deal_id == deal_id)
    ).scalar_one()
    return {"activities": count}


def remove(conn: Connection, deal_id: int) -> None:
    """Its activities and stage-change entries go with it (ON DELETE CASCADE)."""
    raw(conn, deal_id)
    conn.execute(delete(deals).where(deals.c.id == deal_id))
