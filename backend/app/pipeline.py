"""The pipeline board, and the order of cards in each column.

The server owns the order. Each column's positions run 0, 1, 2… from the top;
a move takes the card out of its column, puts it at the index it was dropped
at, and renumbers both columns, all in the caller's transaction.
"""

from sqlalchemy import Connection, bindparam, select, update

from . import clock, deals, people, stages
from .auth import Person
from .db import deals as deals_table


def _column_ids(conn: Connection, stage: str, leave_out: int) -> list[int]:
    query = (
        select(deals_table.c.id)
        .where(deals_table.c.stage == stage, deals_table.c.id != leave_out)
        .order_by(deals_table.c.position, deals_table.c.id)
    )
    return list(conn.execute(query).scalars())


def _number(conn: Connection, ids: list[int]) -> None:
    if ids:
        conn.execute(
            update(deals_table)
            .where(deals_table.c.id == bindparam("deal_id"))
            .values(position=bindparam("new_position")),
            [{"deal_id": deal_id, "new_position": index} for index, deal_id in enumerate(ids)],
        )


def place(conn: Connection, deal_id: int, from_stage: str, to_stage: str, index: int) -> None:
    """Put the card at `index` in `to_stage`'s column, and renumber the columns it touched.

    Only positions change here; the stage itself is `stages.change_stage`'s job.
    """
    target = _column_ids(conn, to_stage, deal_id)
    target.insert(min(index, len(target)), deal_id)
    _number(conn, target)
    if from_stage != to_stage:
        _number(conn, _column_ids(conn, from_stage, deal_id))


def move(conn: Connection, deal_id: int, stage: str, index: int, person: Person | None) -> None:
    """A card dropped on the board: its new place, and the stage rules if its stage changed.

    Dropping a card is a change to that deal, even within its column. The cards it pushes
    along are only renumbered, which isn't a change to them.
    """
    deal = deals.raw(conn, deal_id)
    place(conn, deal_id, deal.stage, stage, index)
    if stage == deal.stage:
        conn.execute(
            update(deals_table)
            .where(deals_table.c.id == deal_id)
            .values(**people.stamp_updated(person), updated_at=clock.now())
        )
    else:
        stages.change_stage(conn, deal, stage, person)


def get_board(conn: Connection) -> dict:
    all_deals = deals.rows(conn, order_by=(deals_table.c.position, deals_table.c.id))
    columns = []
    for stage in stages.STAGES:
        cards = [deal for deal in all_deals if deal["stage"] == stage]
        columns.append(
            {
                "stage": stage,
                "deals": cards,
                "count": len(cards),
                "value": sum(deal["value"] for deal in cards),
                "expected_revenue": sum(deal["expected_revenue"] for deal in cards)
                if stages.is_open(stage)
                else 0.0,
            }
        )
    open_deals = [deal for deal in all_deals if stages.is_open(deal["stage"])]
    today = clock.today()
    won_this_month = [
        deal
        for deal in all_deals
        if deal["stage"] == "won"
        and (deal["close_date"].year, deal["close_date"].month) == (today.year, today.month)
    ]
    return {
        "columns": columns,
        "open_count": len(open_deals),
        "open_value": sum(deal["value"] for deal in open_deals),
        "expected_revenue": sum(deal["expected_revenue"] for deal in open_deals),
        "late_count": sum(1 for deal in open_deals if deal["is_late"]),
        "won_this_month_count": len(won_this_month),
        "won_this_month_value": sum(deal["value"] for deal in won_this_month),
    }
