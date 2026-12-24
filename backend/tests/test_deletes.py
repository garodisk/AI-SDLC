import pytest


@pytest.fixture
def world(client, make):
    """An organization with 2 contacts and 2 deals; 3 activities on the deals, 2 on a contact."""
    org = make.org("Northwind Labs")
    maya = make.contact("Maya Chen", organization_id=org["id"])
    dan = make.contact("Dan Whitaker", organization_id=org["id"])
    rollout = make.deal(org, "Rollout", contact_id=maya["id"])
    renewal = make.deal(org, "Renewal", contact_id=maya["id"])
    make.activity("Deal call", deal_id=rollout["id"])
    make.activity("Deal email", type="email", deal_id=rollout["id"])
    make.activity("Renewal note", type="note", deal_id=renewal["id"])
    make.activity("Maya call", contact_id=maya["id"])
    make.activity("Maya note", type="note", contact_id=maya["id"])
    other = make.org("Atlas Financial")
    make.activity("Elsewhere", deal_id=make.deal(other, "Elsewhere")["id"])
    return {"org": org, "maya": maya, "dan": dan, "rollout": rollout, "renewal": renewal}


def test_deleting_an_organization(client, world):
    org_id = world["org"]["id"]
    assert client.get(f"/api/organizations/{org_id}/delete-impact").json() == {
        "contacts": 2,
        "deals": 2,
        "activities": 3,
    }
    client.delete(f"/api/organizations/{org_id}")
    contacts = {c["name"]: c for c in client.get("/api/contacts").json()}
    assert contacts["Maya Chen"]["organization_id"] is None
    assert contacts["Dan Whitaker"]["organization_id"] is None
    assert [d["name"] for d in client.get("/api/deals?filter=all").json()] == ["Elsewhere"]
    timeline = client.get(f"/api/contacts/{world['maya']['id']}").json()["timeline"]
    assert sorted(a["description"] for a in timeline) == ["Maya call", "Maya note"]


def test_deleting_a_contact(client, world):
    maya_id = world["maya"]["id"]
    assert client.get(f"/api/contacts/{maya_id}/delete-impact").json() == {
        "contacts": 0,
        "deals": 2,
        "activities": 2,
    }
    client.delete(f"/api/contacts/{maya_id}")
    rollout = client.get(f"/api/deals/{world['rollout']['id']}").json()
    assert rollout["contact_id"] is None
    assert len(rollout["timeline"]) == 2


def test_deleting_a_deal(client, world):
    deal_id = world["rollout"]["id"]
    client.post(f"/api/deals/{deal_id}/move", json={"stage": "qualified", "index": 0})
    assert client.get(f"/api/deals/{deal_id}/delete-impact").json()["activities"] == 3
    client.delete(f"/api/deals/{deal_id}")
    maya = client.get(f"/api/contacts/{world['maya']['id']}").json()
    assert sorted(a["description"] for a in maya["timeline"]) == [
        "Maya call",
        "Maya note",
        "Renewal note",
    ]


def test_delete_impact_of_a_missing_record(client):
    for kind in ("organizations", "contacts", "deals"):
        assert client.get(f"/api/{kind}/999/delete-impact").status_code == 404
