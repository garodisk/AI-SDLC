"""Who added and who last changed each record, with two people working in turn.

The rules are in docs/specs/records.md. Maya and Sam are different people to the app because
their tokens carry different emails.
"""

import pytest
from fastapi.testclient import TestClient

from backend.app import seed

from .conftest import Make, sign_in

MAYA = "Maya Chen"
SAM = "Sam Ortiz"


@pytest.fixture
def maya(client):
    return sign_in(TestClient(client.app), "maya.chen@acme.com")


@pytest.fixture
def sam(client):
    return sign_in(TestClient(client.app), "sam.ortiz@acme.com")


def authors(record: dict) -> tuple[str | None, str | None]:
    return record["added_by"], record["changed_by"]


def move(person: TestClient, deal: dict, stage: str, index: int = 0) -> None:
    response = person.post(f"/api/deals/{deal['id']}/move", json={"stage": stage, "index": index})
    assert response.status_code == 200, response.text


def deal_of(person: TestClient, deal: dict) -> dict:
    return person.get(f"/api/deals/{deal['id']}").json()


def contact_of(person: TestClient, contact: dict) -> dict:
    return person.get(f"/api/contacts/{contact['id']}").json()


def records_in(data):
    """Every record-like object anywhere in a response, however deep."""
    if isinstance(data, list):
        for item in data:
            yield from records_in(item)
    elif isinstance(data, dict):
        if "created_at" in data:
            yield data
        for value in data.values():
            yield from records_in(value)


# ---------- Adding ----------


def test_adding_a_record_sets_both_people_to_whoever_added_it(maya):
    make = Make(maya)
    org = make.org()
    contact = make.contact(organization_id=org["id"])
    deal = make.deal(org)
    activity = make.activity(deal_id=deal["id"])
    for record in (org, contact, deal, activity):
        assert authors(record) == (MAYA, MAYA)


def test_the_person_comes_from_the_token_not_the_body(maya):
    body = {"name": "Forged", "added_by": SAM, "changed_by": SAM, "created_by": "someone"}
    created = maya.post("/api/organizations", json=body).json()
    assert authors(created) == (MAYA, MAYA)


# ---------- Changing ----------


def edit_organization(person, org):
    return person.put(f"/api/organizations/{org['id']}", json={"name": "Renamed"}).json()


def edit_contact(person, contact):
    return person.put(f"/api/contacts/{contact['id']}", json={"name": "Renamed"}).json()


def edit_deal(person, deal):
    body = {
        "name": "Renamed",
        "organization_id": deal["organization_id"],
        "value": 1,
        "close_date": "2027-02-01",
    }
    return person.put(f"/api/deals/{deal['id']}", json=body).json()


def edit_activity(person, activity):
    body = {"type": "note", "description": "Renamed", "occurred_at": "2026-12-22T10:00:00"}
    return person.put(f"/api/activities/{activity['id']}", json=body).json()


def mark_activity_done(person, activity):
    return person.post(f"/api/activities/{activity['id']}/done", json={"done": True}).json()


@pytest.mark.parametrize(
    "kind,add,change",
    [
        ("organization", lambda make: make.org(), edit_organization),
        ("contact", lambda make: make.contact(), edit_contact),
        ("deal", lambda make: make.deal(make.org()), edit_deal),
        ("activity", lambda make: make.activity(contact_id=make.contact()["id"]), edit_activity),
        (
            "follow-up marked done",
            lambda make: make.activity(
                contact_id=make.contact()["id"], follow_up_date="2026-12-24"
            ),
            mark_activity_done,
        ),
    ],
)
def test_a_change_sets_only_who_last_changed_it(maya, sam, kind, add, change):
    record = add(Make(maya))
    changed = change(sam, record)
    assert authors(changed) == (MAYA, SAM), kind


def test_a_second_change_by_the_first_person_takes_it_back(maya, sam):
    org = Make(maya).org()
    edit_organization(sam, org)
    assert authors(edit_organization(maya, org)) == (MAYA, MAYA)


# ---------- Deals: moves and stages ----------


def test_moving_a_deal_to_another_stage_is_a_change_to_it(maya, sam):
    deal = Make(maya).deal(Make(maya).org())
    move(sam, deal, "qualified")
    assert authors(deal_of(maya, deal)) == (MAYA, SAM)


def test_moving_a_deal_within_its_column_is_a_change_to_it(maya, sam):
    make = Make(maya)
    org = make.org()
    bottom, top = make.deal(org, "Bottom"), make.deal(org, "Top")
    move(sam, top, "new", index=1)
    assert authors(deal_of(maya, top)) == (MAYA, SAM)
    assert authors(deal_of(maya, bottom)) == (MAYA, MAYA)


def test_changing_the_stage_in_an_edit_is_a_change_to_it(maya, sam):
    deal = Make(maya).deal(Make(maya).org())
    body = {
        "name": deal["name"],
        "organization_id": deal["organization_id"],
        "value": deal["value"],
        "close_date": deal["close_date"],
        "stage": "proposal",
    }
    changed = sam.put(f"/api/deals/{deal['id']}", json=body).json()
    assert authors(changed) == (MAYA, SAM)


def test_the_stage_change_entry_is_added_by_whoever_moved_the_deal(maya, sam):
    deal = Make(maya).deal(Make(maya).org())
    move(sam, deal, "qualified")
    entry = deal_of(maya, deal)["timeline"][0]
    assert entry["type"] == "stage_change"
    assert authors(entry) == (SAM, SAM)


def test_a_stage_change_entry_cannot_be_changed(maya, sam):
    deal = Make(maya).deal(Make(maya).org())
    move(maya, deal, "qualified")
    entry = deal_of(maya, deal)["timeline"][0]
    body = {"type": "note", "description": "x", "occurred_at": "2026-12-22T10:00:00"}
    assert sam.put(f"/api/activities/{entry['id']}", json=body).status_code == 409
    assert authors(deal_of(maya, deal)["timeline"][0]) == (MAYA, MAYA)


# ---------- Deals won ----------


@pytest.fixture
def lead_with_a_deal(maya):
    """Maya's contact, a lead, with a deal of theirs in New."""
    make = Make(maya)
    org = make.org()
    contact = make.contact(organization_id=org["id"])
    return contact, make.deal(org, contact_id=contact["id"])


def test_moving_a_deal_to_won_is_a_change_to_its_contact_by_the_mover(maya, sam, lead_with_a_deal):
    contact, deal = lead_with_a_deal
    move(sam, deal, "won")
    after = contact_of(maya, contact)
    assert after["status"] == "customer"
    assert authors(after) == (MAYA, SAM)


def test_editing_a_deal_to_won_is_a_change_to_its_contact_by_the_editor(
    maya, sam, lead_with_a_deal
):
    contact, deal = lead_with_a_deal
    body = {
        "name": deal["name"],
        "organization_id": deal["organization_id"],
        "contact_id": contact["id"],
        "value": deal["value"],
        "close_date": deal["close_date"],
        "stage": "won",
    }
    assert sam.put(f"/api/deals/{deal['id']}", json=body).status_code == 200
    assert authors(contact_of(maya, contact)) == (MAYA, SAM)


def test_adding_a_won_deal_is_a_change_to_its_contact_by_whoever_added_it(maya, sam):
    make = Make(maya)
    org = make.org()
    contact = make.contact(organization_id=org["id"])
    Make(sam).deal(org, contact_id=contact["id"], stage="won")
    assert authors(contact_of(maya, contact)) == (MAYA, SAM)


def test_a_contact_who_is_already_a_customer_is_not_changed_by_another_win(maya, sam):
    make = Make(maya)
    org = make.org()
    customer = make.contact(organization_id=org["id"], status="customer")
    deal = make.deal(org, contact_id=customer["id"])
    move(sam, deal, "won")
    assert authors(contact_of(maya, customer)) == (MAYA, MAYA)
    assert authors(deal_of(maya, deal)) == (MAYA, SAM)


def test_moving_a_deal_to_lost_leaves_its_contact_alone(maya, sam, lead_with_a_deal):
    contact, deal = lead_with_a_deal
    move(sam, deal, "lost")
    assert authors(contact_of(maya, contact)) == (MAYA, MAYA)


# ---------- What doesn't count ----------


def test_deleting_an_organization_does_not_change_the_contacts_it_leaves(maya, sam):
    make = Make(maya)
    org = make.org()
    contact = make.contact(organization_id=org["id"])
    assert sam.delete(f"/api/organizations/{org['id']}").status_code == 204
    left = contact_of(maya, contact)
    assert left["organization_id"] is None
    assert authors(left) == (MAYA, MAYA)


def test_deleting_a_contact_does_not_change_the_deals_it_leaves(maya, sam):
    make = Make(maya)
    org = make.org()
    contact = make.contact(organization_id=org["id"])
    deal = make.deal(org, contact_id=contact["id"])
    assert sam.delete(f"/api/contacts/{contact['id']}").status_code == 204
    left = deal_of(maya, deal)
    assert left["contact_id"] is None
    assert authors(left) == (MAYA, MAYA)


def test_adding_a_deal_does_not_change_the_cards_it_pushes_down(maya, sam):
    make = Make(maya)
    org = make.org()
    first = make.deal(org, "First")
    Make(sam).deal(org, "Second")
    assert authors(deal_of(maya, first)) == (MAYA, MAYA)


def test_moving_a_card_does_not_change_the_cards_it_renumbers(maya, sam):
    make = Make(maya)
    org = make.org()
    stays, moves = make.deal(org, "Stays"), make.deal(org, "Moves")
    other_column = make.deal(org, "Other", stage="qualified")
    move(sam, moves, "qualified", index=0)
    for untouched in (stays, other_column):
        assert authors(deal_of(maya, untouched)) == (MAYA, MAYA)


# ---------- Sample data ----------


@pytest.fixture
def sample_data(engine):
    with engine.begin() as conn:
        seed.fill(conn)


def test_sample_data_has_no_author_until_someone_changes_it(maya, sample_data):
    org = maya.get("/api/organizations").json()[0]
    assert authors(org) == (None, None)
    assert authors(edit_organization(maya, org)) == (None, MAYA)


# ---------- Reading ----------


def test_every_read_that_returns_a_record_names_its_authors(maya, sam):
    make = Make(maya)
    org = make.org()
    contact = make.contact(organization_id=org["id"])
    deal = make.deal(org, contact_id=contact["id"])
    make.activity(contact_id=contact["id"], follow_up_date="2026-12-24")
    make.activity(deal_id=deal["id"], occurred_at="2026-12-22T09:00:00")
    reads = [
        "/api/organizations",
        f"/api/organizations/{org['id']}",
        "/api/contacts",
        f"/api/contacts/{contact['id']}",
        "/api/deals?filter=all",
        f"/api/deals/{deal['id']}",
        "/api/activities",
        "/api/pipeline",
        "/api/dashboard",
    ]
    for path in reads:
        found = list(records_in(sam.get(path).json()))
        assert found, path
        assert all(authors(record) == (MAYA, MAYA) for record in found), path
