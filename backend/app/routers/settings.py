from fastapi import APIRouter

from .. import settings
from ..schemas import Settings, SettingsUpdate
from . import DB

router = APIRouter(prefix="/settings", tags=["settings"])


@router.get("", response_model=Settings)
def get_settings(db: DB):
    with db.connect() as conn:
        return settings.read(conn)


@router.put("", response_model=Settings)
def update_settings(data: SettingsUpdate, db: DB):
    with db.begin() as conn:
        settings.save(conn, data)
        return settings.read(conn)
