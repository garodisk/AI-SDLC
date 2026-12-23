from fastapi import APIRouter

from .. import activities
from ..schemas import Activity, ActivityIn, ActivityUpdate, DoneIn
from . import DB

router = APIRouter(prefix="/activities", tags=["activities"])


@router.get("", response_model=list[Activity])
def list_activities(db: DB):
    """Every activity and stage-change entry, newest first."""
    with db.connect() as conn:
        return activities.rows(conn)


@router.post("", response_model=Activity, status_code=201)
def create_activity(data: ActivityIn, db: DB):
    with db.begin() as conn:
        return activities.get(conn, activities.create(conn, data))


@router.put("/{activity_id}", response_model=Activity)
def update_activity(activity_id: int, data: ActivityUpdate, db: DB):
    """Stage-change entries answer 409."""
    with db.begin() as conn:
        activities.edit(conn, activity_id, data)
        return activities.get(conn, activity_id)


@router.post("/{activity_id}/done", response_model=Activity)
def set_activity_done(activity_id: int, data: DoneIn, db: DB):
    with db.begin() as conn:
        activities.set_done(conn, activity_id, data.done)
        return activities.get(conn, activity_id)


@router.delete("/{activity_id}", status_code=204)
def delete_activity(activity_id: int, db: DB):
    """Stage-change entries answer 409."""
    with db.begin() as conn:
        activities.remove(conn, activity_id)
