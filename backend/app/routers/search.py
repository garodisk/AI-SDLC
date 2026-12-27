from fastapi import APIRouter

from .. import search
from ..schemas import SearchResults
from . import DB

router = APIRouter(tags=["search"])


@router.get("/search", response_model=SearchResults)
def search_records(db: DB, q: str = ""):
    """Up to 5 organizations, contacts and deals whose names contain `q`, ignoring case."""
    with db.connect() as conn:
        return search.find(conn, q)
