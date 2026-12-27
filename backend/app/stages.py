"""Everything about deal stages, and the stage rules in one function.

Both ways of changing a stage, editing a deal and moving its card, call
`change_stage`, so the rules can't drift apart.
"""

from datetime import date

from sqlalchemy import Connection, Row, update

from . import clock, people
from .auth import Person
from .db import activities, contacts, deals

STAGES = ("new", "qualified", "proposal", "negotiation", "won", "lost")
OPEN_STAGES = ("new", "qualified", "proposal", "negotiation")
CLOSED_STAGES = ("won", "lost")
LABELS = {
    "new": "New",
    "qualified": "Qualified",
    "proposal": "Proposal",
    "negotiation": "Negotiation",
    "won": "Won",
    "lost": "Lost",
}
USUAL_PROBABILITY = {
    "new": 10,
    "qualified": 25,
    "proposal": 50,
    "negotiation": 75,
    "won": 100,
    "lost": 0,
}


def is_open(stage: str) -> bool:
    return stage in OPEN_STAGES


def is_late(stage: str, close_date: date, today: date | None = None) -> bool:
    """Open, with a close date before today."""
    return is_open(stage) and close_date < (today or clock.today())


def probability_for(stage: str, given: int | None) -> int:
    """Won and Lost are locked; open stages keep a probability given by hand."""
    if stage in CLOSED_STAGES or given is None:
        return USUAL_PROBABILITY[stage]
    return given


def change_stage(
    conn: Connection,
    deal: Row,
    new_stage: str,
    person: Person | None,
    *,
    probability: int | None = None,
) -> None:
    """Move a deal to a new stage and apply the stage rules.

    - The probability becomes the new stage's usual one, unless one is given
      for an open stage.
    - Won and Lost set the close date to today; Won makes the main contact a customer.
    - Moving out of Won or Lost changes only the stage and probability.
    - A "Moved from X to Y" entry goes on the deal's timeline.
    - `person` made the change: it's the deal's last change, and the contact's when Won makes
      them a customer, and it added the timeline entry.

    `deal` is the deal as it was before the change. The card's position is
    pipeline.py's job.
    """
    if new_stage == deal.stage:
        return
    now = clock.now()
    values = {
        "stage": new_stage,
        "probability": probability_for(new_stage, probability),
        **people.stamp_updated(person),
        "updated_at": now,
    }
    if new_stage in CLOSED_STAGES:
        values["close_date"] = clock.today()  # a calendar date, in the server's time zone
    conn.execute(update(deals).where(deals.c.id == deal.id).values(**values))

    if new_stage == "won" and deal.contact_id is not None:
        conn.execute(
            update(contacts)
            .where(contacts.c.id == deal.contact_id, contacts.c.status != "customer")
            .values(status="customer", **people.stamp_updated(person), updated_at=now)
        )

    conn.execute(
        activities.insert().values(
            type="stage_change",
            deal_id=deal.id,
            description=f"Moved from {LABELS[deal.stage]} to {LABELS[new_stage]}",
            occurred_at=now,
            done=False,
            **people.stamp_created(person),
            created_at=now,
            updated_at=now,
        )
    )
