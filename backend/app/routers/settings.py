from fastapi import APIRouter

from .. import settings
from ..schemas import Settings, SettingsUpdate
from . import DB, CurrentPerson

router = APIRouter(prefix="/settings", tags=["settings"])


@router.get("", response_model=Settings)
def get_settings(db: DB, person: CurrentPerson):
    with db.connect() as conn:
        return settings.read(conn, person.id)


@router.put("", response_model=Settings)
def update_settings(data: SettingsUpdate, db: DB, person: CurrentPerson):
    with db.begin() as conn:
        settings.save(conn, person.id, data)
        return settings.read(conn, person.id)
