from fastapi import APIRouter

from .. import dashboard
from ..schemas import Dashboard
from . import DB

router = APIRouter(tags=["dashboard"])


@router.get("/dashboard", response_model=Dashboard)
def get_dashboard(db: DB):
    with db.connect() as conn:
        return dashboard.figures(conn)
