from fastapi import APIRouter

from .. import deals, pipeline
from ..schemas import Board, Deal, DealDetail, DealFilter, DealIn, DeleteImpact, MoveIn
from . import DB, CurrentPerson

router = APIRouter(prefix="/deals", tags=["deals"])


@router.get("", response_model=list[Deal])
def list_deals(db: DB, filter: DealFilter = "open"):
    with db.connect() as conn:
        return deals.filtered(conn, filter)


@router.post("", response_model=DealDetail, status_code=201)
def create_deal(data: DealIn, db: DB, person: CurrentPerson):
    with db.begin() as conn:
        return deals.detail(conn, deals.create(conn, data, person))


@router.get("/{deal_id}", response_model=DealDetail)
def get_deal(deal_id: int, db: DB):
    with db.connect() as conn:
        return deals.detail(conn, deal_id)


@router.put("/{deal_id}", response_model=DealDetail)
def update_deal(deal_id: int, data: DealIn, db: DB, person: CurrentPerson):
    """A stage change applies the stage rules. Send `probability` only when the user set it."""
    with db.begin() as conn:
        deals.edit(conn, deal_id, data, person)
        return deals.detail(conn, deal_id)


@router.post("/{deal_id}/move", response_model=Board)
def move_deal(deal_id: int, data: MoveIn, db: DB, person: CurrentPerson):
    """Put the card at `index` in `stage`'s column, and return the board."""
    with db.begin() as conn:
        pipeline.move(conn, deal_id, data.stage, data.index, person)
        return pipeline.get_board(conn)


@router.get("/{deal_id}/delete-impact", response_model=DeleteImpact)
def deal_delete_impact(deal_id: int, db: DB):
    with db.connect() as conn:
        return deals.delete_impact(conn, deal_id)


@router.delete("/{deal_id}", status_code=204)
def delete_deal(deal_id: int, db: DB):
    with db.begin() as conn:
        deals.remove(conn, deal_id)
