from fastapi import APIRouter

from .. import contacts
from ..schemas import Contact, ContactDetail, ContactIn, DeleteImpact, Status
from . import DB, CurrentPerson

router = APIRouter(prefix="/contacts", tags=["contacts"])


@router.get("", response_model=list[Contact])
def list_contacts(db: DB, status: Status | None = None):
    with db.connect() as conn:
        return contacts.filtered(conn, status)


@router.post("", response_model=ContactDetail, status_code=201)
def create_contact(data: ContactIn, db: DB, person: CurrentPerson):
    with db.begin() as conn:
        return contacts.detail(conn, contacts.create(conn, data, person))


@router.get("/{contact_id}", response_model=ContactDetail)
def get_contact(contact_id: int, db: DB):
    with db.connect() as conn:
        return contacts.detail(conn, contact_id)


@router.put("/{contact_id}", response_model=ContactDetail)
def update_contact(contact_id: int, data: ContactIn, db: DB, person: CurrentPerson):
    with db.begin() as conn:
        contacts.edit(conn, contact_id, data, person)
        return contacts.detail(conn, contact_id)


@router.get("/{contact_id}/delete-impact", response_model=DeleteImpact)
def contact_delete_impact(contact_id: int, db: DB):
    with db.connect() as conn:
        return contacts.delete_impact(conn, contact_id)


@router.delete("/{contact_id}", status_code=204)
def delete_contact(contact_id: int, db: DB):
    with db.begin() as conn:
        contacts.remove(conn, contact_id)
