import pytest

from backend.app import stages

from .conftest import TODAY


def put(client, deal, **changes):
    body = {
        "name": deal["name"],
        "organization_id": deal["organization_id"],
        "contact_id": deal["contact_id"],
        "stage": deal["stage"],
        "value": deal["value"],
        "close_date": deal["close_date"],
        **changes,
    }
    response = client.put(f"/api/deals/{deal['id']}", json=body)
    assert response.status_code == 200, response.text
    return response.json()


def move(client, deal, stage, index=0):
    response = client.post(f"/api/deals/{deal['id']}/move", json={"stage": stage, "index": index})
    assert response.status_code == 200, response.text
    return client.get(f"/api/deals/{deal['id']}").json()


def stage_entries(deal):
    return [a["description"] for a in deal["timeline"] if a["type"] == "stage_change"]


def test_usual_probabilities_match_the_intent():
    assert stages.USUAL_PROBABILITY == {
        "new": 10,
        "qualified": 25,
        "proposal": 50,
        "negotiation": 75,
        "won": 100,
        "lost": 0,
    }


@pytest.mark.parametrize("stage,expected", list(stages.USUAL_PROBABILITY.items()))
def test_each_stage_has_its_usual_probability(client, make, stage, expected):
    deal = make.deal(make.org(), stage="new" if stage != "new" else "qualified")
    assert move(client, deal, stage)["probability"] == expected


def test_stage_change_replaces_a_hand_set_probability(client, make):
    deal = make.deal(make.org(), stage="proposal", probability=65)
    assert put(client, deal, stage="negotiation")["probability"] == 75


def test_hand_set_probability_is_kept_while_the_stage_stays(client, make):
    deal = make.deal(make.org(), stage="proposal")
    deal = put(client, deal, probability=65)
    assert deal["probability"] == 65
    # A later edit that doesn't send a probability keeps it.
    assert put(client, deal, name="Renamed")["probability"] == 65


def test_probability_sent_with_a_stage_change_is_kept(client, make):
    deal = make.deal(make.org(), stage="proposal")
    assert put(client, deal, stage="negotiation", probability=90)["probability"] == 90


@pytest.mark.parametrize("stage,locked", [("won", 100), ("lost", 0)])
def test_won_and_lost_are_locked(client, make, stage, locked):
    deal = make.deal(make.org(), stage=stage, probability=40)
    assert deal["probability"] == locked
    assert put(client, deal, probability=55)["probability"] == locked
    other = make.deal(make.org("Other"), stage="new")
    assert put(client, other, stage=stage, probability=55)["probability"] == locked


@pytest.mark.parametrize("stage", ["won", "lost"])
def test_won_and_lost_set_the_close_date_to_today(client, make, stage):
    deal = make.deal(make.org(), stage="negotiation", close_date="2027-02-01")
    assert move(client, deal, stage)["close_date"] == TODAY.isoformat()
    other = make.deal(make.org("Other"), stage="negotiation", close_date="2027-02-01")
    assert (
        put(client, other, stage=stage, close_date="2027-05-05")["close_date"] == TODAY.isoformat()
    )


def test_won_makes_the_contact_a_customer(client, make):
    org = make.org()
    contact = make.contact(organization_id=org["id"], status="qualified")
    deal = make.deal(org, stage="negotiation", contact_id=contact["id"])
    move(client, deal, "won")
    assert client.get(f"/api/contacts/{contact['id']}").json()["status"] == "customer"


def test_lost_leaves_the_contact_alone(client, make):
    org = make.org()
    contact = make.contact(organization_id=org["id"], status="qualified")
    move(client, make.deal(org, stage="negotiation", contact_id=contact["id"]), "lost")
    assert client.get(f"/api/contacts/{contact['id']}").json()["status"] == "qualified"


def test_won_with_no_contact_works(client, make):
    assert move(client, make.deal(make.org(), stage="negotiation"), "won")["stage"] == "won"


def test_moving_out_of_won_changes_only_stage_and_probability(client, make):
    org = make.org()
    contact = make.contact(organization_id=org["id"])
    deal = move(client, make.deal(org, stage="negotiation", contact_id=contact["id"]), "won")
    reopened = move(client, deal, "proposal")
    assert reopened["stage"] == "proposal" and reopened["probability"] == 50
    assert reopened["close_date"] == TODAY.isoformat()
    assert client.get(f"/api/contacts/{contact['id']}").json()["status"] == "customer"


def test_every_change_writes_one_entry(client, make):
    deal = make.deal(make.org(), stage="proposal")
    deal = move(client, deal, "negotiation")
    deal = move(client, deal, "negotiation", 0)  # same column: no entry
    deal = put(client, deal, stage="won")
    assert stage_entries(deal) == [
        "Moved from Negotiation to Won",
        "Moved from Proposal to Negotiation",
    ]


def test_edit_and_move_give_identical_results(client, make):
    org = make.org()
    contact_a = make.contact("A", organization_id=org["id"])
    contact_b = make.contact("B", organization_id=org["id"])
    by_edit = put(
        client, make.deal(org, "X", stage="proposal", contact_id=contact_a["id"]), stage="won"
    )
    by_move = move(client, make.deal(org, "Y", stage="proposal", contact_id=contact_b["id"]), "won")
    for field in ("stage", "probability", "close_date"):
        assert by_edit[field] == by_move[field]
    assert stage_entries(by_edit) == stage_entries(by_move)
    statuses = {c["name"]: c["status"] for c in client.get("/api/contacts").json()}
    assert statuses == {"A": "customer", "B": "customer"}
