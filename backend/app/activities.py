"""Activities: notes, calls, emails and the app's stage-change entries, and timelines."""

from datetime import date

from sqlalchemy import Connection, Row, delete, or_, select, update

from . import clock, db, errors, people
from .auth import Person
from .db import activities, contacts, deals
from .schemas import ActivityIn, ActivityUpdate

NEWEST_FIRST = (activities.c.occurred_at.desc(), activities.c.id.desc())


def _select():
    return people.with_authors(
        select(
            activities,
            contacts.c.name.label("contact_name"),
            deals.c.name.label("deal_name"),
        ).select_from(
            activities.outerjoin(contacts, activities.c.contact_id == contacts.c.id).outerjoin(
                deals, activities.c.deal_id == deals.c.id
            )
        ),
        activities,
    )


def is_overdue(follow_up_date: date | None, done: bool, today: date | None = None) -> bool:
    return follow_up_date is not None and not done and follow_up_date < (today or clock.today())


def _to_dict(row: Row) -> dict:
    activity = dict(row._mapping)
    activity.update(people.author_names(activity))
    activity["is_overdue"] = is_overdue(activity["follow_up_date"], activity["done"])
    return activity


def rows(conn: Connection, *where, order_by=NEWEST_FIRST, limit: int | None = None) -> list[dict]:
    query = _select().where(*where).order_by(*order_by).limit(limit)
    return [_to_dict(row) for row in conn.execute(query)]


def deal_timeline(conn: Connection, deal_id: int) -> list[dict]:
    return rows(conn, activities.c.deal_id == deal_id)


def contact_timeline(conn: Connection, contact_id: int) -> list[dict]:
    """Their own activities, plus everything on deals where they're the main contact."""
    their_deals = select(deals.c.id).where(deals.c.contact_id == contact_id)
    return rows(
        conn, or_(activities.c.contact_id == contact_id, activities.c.deal_id.in_(their_deals))
    )


def follow_ups(conn: Connection, until: date) -> list[dict]:
    """Follow-ups not done, due on or before `until`: overdue ones included."""
    return rows(
        conn,
        activities.c.follow_up_date.is_not(None),
        activities.c.follow_up_date <= until,
        activities.c.done.is_(False),
        order_by=(activities.c.follow_up_date, activities.c.occurred_at, activities.c.id),
    )


def recent(conn: Connection, limit: int = 10) -> list[dict]:
    return rows(conn, activities.c.occurred_at <= clock.now(), limit=limit)


def _raw(conn: Connection, activity_id: int) -> Row:
    row = conn.execute(select(activities).where(activities.c.id == activity_id)).first()
    if row is None:
        raise errors.NotFound("That activity doesn't exist.")
    return row


def get(conn: Connection, activity_id: int) -> dict:
    found = rows(conn, activities.c.id == activity_id)
    if not found:
        raise errors.NotFound("That activity doesn't exist.")
    return found[0]


def _logged(conn: Connection, activity_id: int) -> Row:
    row = _raw(conn, activity_id)
    if row.type == "stage_change":
        raise errors.Conflict(
            "Stage changes are written by the app, so they can't be changed or deleted."
        )
    return row


def create(conn: Connection, data: ActivityIn, person: Person | None) -> int:
    if data.contact_id is not None:
        parent = conn.execute(select(contacts.c.id).where(contacts.c.id == data.contact_id)).first()
        if parent is None:
            raise errors.Invalid("That contact doesn't exist.")
    else:
        parent = conn.execute(select(deals.c.id).where(deals.c.id == data.deal_id)).first()
        if parent is None:
            raise errors.Invalid("That deal doesn't exist.")
    now = clock.now()
    result = conn.execute(
        activities.insert().values(
            type=data.type,
            contact_id=data.contact_id,
            deal_id=data.deal_id,
            description=data.description,
            occurred_at=clock.as_stored(data.occurred_at or now),
            follow_up_date=data.follow_up_date,
            done=False,
            **people.stamp_created(person),
            created_at=now,
            updated_at=now,
        )
    )
    return db.inserted_id(result)


def edit(conn: Connection, activity_id: int, data: ActivityUpdate, person: Person | None) -> None:
    old = _logged(conn, activity_id)
    conn.execute(
        update(activities)
        .where(activities.c.id == activity_id)
        .values(
            type=data.type,
            description=data.description,
            occurred_at=clock.as_stored(data.occurred_at),
            follow_up_date=data.follow_up_date,
            done=old.done if data.follow_up_date is not None else False,
            **people.stamp_updated(person),
            updated_at=clock.now(),
        )
    )


def set_done(conn: Connection, activity_id: int, done: bool, person: Person | None) -> None:
    row = _raw(conn, activity_id)
    if row.follow_up_date is None:
        raise errors.Invalid("Only an activity with a follow-up date can be marked done.")
    conn.execute(
        update(activities)
        .where(activities.c.id == activity_id)
        .values(done=done, **people.stamp_updated(person), updated_at=clock.now())
    )


def remove(conn: Connection, activity_id: int) -> None:
    _logged(conn, activity_id)
    conn.execute(delete(activities).where(activities.c.id == activity_id))
