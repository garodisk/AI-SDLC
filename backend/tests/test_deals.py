from .conftest import TODAY


def test_crud(client, make):
    org = make.org()
    contact = make.contact(organization_id=org["id"])
    deal = make.deal(
        org, "Analytics platform rollout", contact_id=contact["id"], value=48500, stage="proposal"
    )
    assert deal["organization_name"] == "Northwind Labs"
    assert deal["contact_name"] == "Maya Chen"
    assert deal["probability"] == 50
    assert deal["expected_revenue"] == 24250

    body = {
        "name": "Rollout phase 2",
        "organization_id": org["id"],
        "contact_id": None,
        "stage": "proposal",
        "value": 50000,
        "close_date": "2027-02-15",
    }
    updated = client.put(f"/api/deals/{deal['id']}", json=body).json()
    assert updated["name"] == "Rollout phase 2" and updated["contact_id"] is None
    assert updated["value"] == 50000 and updated["close_date"] == "2027-02-15"

    assert client.delete(f"/api/deals/{deal['id']}").status_code == 204
    assert client.get(f"/api/deals/{deal['id']}").status_code == 404


def test_organization_is_required(client):
    response = client.post("/api/deals", json={"name": "A", "value": 1, "close_date": "2027-01-01"})
    assert response.status_code == 422
    response = client.post(
        "/api/deals",
        json={"name": "A", "organization_id": 999, "value": 1, "close_date": "2027-01-01"},
    )
    assert response.status_code == 422


def test_contact_must_belong_to_the_organization(client, make):
    org = make.org("Northwind Labs")
    other = make.org("Atlas Financial")
    outsider = make.contact("Hannah Becker", organization_id=other["id"])
    body = {
        "name": "A",
        "organization_id": org["id"],
        "contact_id": outsider["id"],
        "value": 1,
        "close_date": "2027-01-01",
    }
    response = client.post("/api/deals", json=body)
    assert response.status_code == 422
    assert response.json()["detail"] == "The main contact must work at the deal's organization."


def test_a_deal_keeps_a_contact_who_moved_organization(client, make):
    org = make.org("Northwind Labs")
    other = make.org("Atlas Financial")
    maya = make.contact(organization_id=org["id"])
    deal = make.deal(org, contact_id=maya["id"], stage="new")
    client.put(
        f"/api/contacts/{maya['id']}", json={"name": "Maya Chen", "organization_id": other["id"]}
    )

    body = {
        "name": "Renamed",
        "organization_id": org["id"],
        "contact_id": maya["id"],
        "stage": "proposal",
        "value": 20000,
        "close_date": "2027-01-31",
    }
    response = client.put(f"/api/deals/{deal['id']}", json=body)
    assert response.status_code == 200, response.text
    assert response.json()["contact_id"] == maya["id"] and response.json()["stage"] == "proposal"

    # Choosing them again for a different organization's deal is still refused.
    third = make.org("Bluestem Bank")
    response = client.put(f"/api/deals/{deal['id']}", json={**body, "organization_id": third["id"]})
    assert response.status_code == 422


def test_value_and_probability_limits(client, make):
    org = make.org()
    base = {"name": "A", "organization_id": org["id"], "close_date": "2027-01-01"}
    assert client.post("/api/deals", json={**base, "value": -1}).status_code == 422
    assert client.post("/api/deals", json={**base, "value": 0}).status_code == 201
    assert (
        client.post("/api/deals", json={**base, "value": 1, "probability": 101}).status_code == 422
    )
    assert (
        client.post("/api/deals", json={**base, "value": 1, "probability": -1}).status_code == 422
    )


def test_new_deal_takes_the_usual_probability_unless_given(make):
    org = make.org()
    assert make.deal(org, stage="negotiation")["probability"] == 75
    assert make.deal(org, stage="negotiation", probability=60)["probability"] == 60


def test_late_means_open_with_a_past_close_date(make):
    org = make.org()
    yesterday = "2026-12-22"
    assert make.deal(org, stage="qualified", close_date=yesterday)["is_late"] is True
    assert make.deal(org, stage="qualified", close_date=TODAY.isoformat())["is_late"] is False
    assert make.deal(org, stage="won", close_date=yesterday)["is_late"] is False
    assert make.deal(org, stage="lost", close_date=yesterday)["is_late"] is False


def test_filter(client, make):
    org = make.org()
    make.deal(org, "Open", stage="new")
    make.deal(org, "Won", stage="won")
    make.deal(org, "Lost", stage="lost")

    def names(which):
        return [d["name"] for d in client.get(f"/api/deals?filter={which}").json()]

    assert names("open") == ["Open"]
    assert names("won") == ["Won"]
    assert names("lost") == ["Lost"]
    assert sorted(names("all")) == ["Lost", "Open", "Won"]
    assert [d["name"] for d in client.get("/api/deals").json()] == ["Open"]


def test_list_is_soonest_close_date_first(client, make):
    org = make.org()
    make.deal(org, "Later", close_date="2027-03-01")
    make.deal(org, "Sooner", close_date="2027-01-05")
    assert [d["name"] for d in client.get("/api/deals").json()] == ["Sooner", "Later"]


def test_the_lists_and_the_page_name_who_added_and_last_changed_the_deal(client, make, as_person):
    deal = make.deal(make.org())
    client.post(
        f"/api/deals/{deal['id']}/move",
        json={"stage": "qualified", "index": 0},
        headers=as_person("sam.ortiz@acme.com"),
    )
    listed = client.get("/api/deals").json()[0]
    page = client.get(f"/api/deals/{deal['id']}").json()
    for record in (listed, page):
        assert (record["added_by"], record["changed_by"]) == ("Test", "Sam Ortiz")


def test_a_value_must_fit_its_column(client, make):
    org = make.org()
    body = {"name": "A", "organization_id": org["id"], "close_date": "2027-01-01"}
    assert client.post("/api/deals", json={**body, "value": 2_147_483_647}).status_code == 201
    assert client.post("/api/deals", json={**body, "value": 2_147_483_648}).status_code == 422
