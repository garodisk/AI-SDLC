from fastapi import APIRouter

from .. import pipeline
from ..schemas import Board
from . import DB

router = APIRouter(tags=["pipeline"])


@router.get("/pipeline", response_model=Board)
def get_pipeline(db: DB):
    with db.connect() as conn:
        return pipeline.get_board(conn)
