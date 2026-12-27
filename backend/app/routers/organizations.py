from fastapi import APIRouter

from .. import organizations
from ..schemas import DeleteImpact, OrganizationDetail, OrganizationIn, OrganizationRow
from . import DB, CurrentPerson

router = APIRouter(prefix="/organizations", tags=["organizations"])


@router.get("", response_model=list[OrganizationRow])
def list_organizations(db: DB):
    with db.connect() as conn:
        return organizations.rows(conn)


@router.post("", response_model=OrganizationDetail, status_code=201)
def create_organization(data: OrganizationIn, db: DB, person: CurrentPerson):
    with db.begin() as conn:
        return organizations.detail(conn, organizations.create(conn, data, person))


@router.get("/{organization_id}", response_model=OrganizationDetail)
def get_organization(organization_id: int, db: DB):
    with db.connect() as conn:
        return organizations.detail(conn, organization_id)


@router.put("/{organization_id}", response_model=OrganizationDetail)
def update_organization(organization_id: int, data: OrganizationIn, db: DB, person: CurrentPerson):
    with db.begin() as conn:
        organizations.edit(conn, organization_id, data, person)
        return organizations.detail(conn, organization_id)


@router.get("/{organization_id}/delete-impact", response_model=DeleteImpact)
def organization_delete_impact(organization_id: int, db: DB):
    with db.connect() as conn:
        return organizations.delete_impact(conn, organization_id)


@router.delete("/{organization_id}", status_code=204)
def delete_organization(organization_id: int, db: DB):
    with db.begin() as conn:
        organizations.remove(conn, organization_id)
