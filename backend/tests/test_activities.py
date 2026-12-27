from .conftest import TODAY


def test_log_on_a_contact_or_a_deal(client, make):
    org = make.org()
    contact = make.contact(organization_id=org["id"])
    deal = make.deal(org)
    on_contact = make.activity(
        "Intro call", contact_id=contact["id"], occurred_at="2026-12-22T15:30:00"
    )
    on_deal = make.activity(
        "Sent pricing", type="email", deal_id=deal["id"], follow_up_date="2026-12-28"
    )
    assert (
        on_contact["contact_name"] == "Maya Chen"
        and on_contact["occurred_at"] == "2026-12-22T15:30:00Z"
    )
    assert on_deal["deal_name"] == deal["name"] and on_deal["follow_up_date"] == "2026-12-28"
    assert on_deal["occurred_at"] == "2026-12-23T10:00:00Z"  # defaults to now
    assert on_deal["done"] is False


def test_needs_exactly_one_parent(client, make):
    org = make.org()
    contact = make.contact(organization_id=org["id"])
    deal = make.deal(org)
    both = {"type": "note", "description": "x", "contact_id": contact["id"], "deal_id": deal["id"]}
    assert client.post("/api/activities", json=both).status_code == 422
    assert (
        client.post("/api/activities", json={"type": "note", "description": "x"}).status_code == 422
    )
    assert (
        client.post(
            "/api/activities", json={"type": "note", "description": "x", "deal_id": 999}
        ).status_code
        == 422
    )


def test_description_is_required_and_limited(client, make):
    contact = make.contact()
    base = {"type": "note", "contact_id": contact["id"]}
    assert client.post("/api/activities", json={**base, "description": " "}).status_code == 422
    assert (
        client.post("/api/activities", json={**base, "description": "x" * 2001}).status_code == 422
    )
    assert (
        client.post("/api/activities", json={**base, "description": "x" * 2000}).status_code == 201
    )


def test_users_cannot_log_stage_changes(client, make):
    contact = make.contact()
    body = {"type": "stage_change", "description": "x", "contact_id": contact["id"]}
    assert client.post("/api/activities", json=body).status_code == 422


def test_edit_and_delete(client, make):
    activity = make.activity(contact_id=make.contact()["id"])
    body = {
        "type": "note",
        "description": "Updated",
        "occurred_at": "2026-12-20T09:00:00",
        "follow_up_date": None,
    }
    updated = client.put(f"/api/activities/{activity['id']}", json=body).json()
    assert updated["type"] == "note" and updated["description"] == "Updated"
    assert client.delete(f"/api/activities/{activity['id']}").status_code == 204
    assert client.delete(f"/api/activities/{activity['id']}").status_code == 404


def test_stage_change_entries_refuse_edits_and_deletes(client, make):
    deal = make.deal(make.org(), stage="new")
    client.post(f"/api/deals/{deal['id']}/move", json={"stage": "qualified", "index": 0})
    entry = client.get(f"/api/deals/{deal['id']}").json()["timeline"][0]
    assert entry["type"] == "stage_change"
    body = {"type": "note", "description": "x", "occurred_at": "2026-12-20T09:00:00"}
    assert client.put(f"/api/activities/{entry['id']}", json=body).status_code == 409
    response = client.delete(f"/api/activities/{entry['id']}")
    assert response.status_code == 409
    assert "can't be changed or deleted" in response.json()["detail"]


def test_done_and_undone(client, make):
    activity = make.activity(contact_id=make.contact()["id"], follow_up_date="2026-12-24")
    assert (
        client.post(f"/api/activities/{activity['id']}/done", json={"done": True}).json()["done"]
        is True
    )
    assert (
        client.post(f"/api/activities/{activity['id']}/done", json={"done": False}).json()["done"]
        is False
    )


def test_only_follow_ups_can_be_done(client, make):
    activity = make.activity(contact_id=make.contact()["id"])
    assert (
        client.post(f"/api/activities/{activity['id']}/done", json={"done": True}).status_code
        == 422
    )


def test_overdue(make):
    contact = make.contact()
    assert (
        make.activity(contact_id=contact["id"], follow_up_date="2026-12-22")["is_overdue"] is True
    )
    assert (
        make.activity(contact_id=contact["id"], follow_up_date=TODAY.isoformat())["is_overdue"]
        is False
    )
    assert make.activity(contact_id=contact["id"])["is_overdue"] is False


def test_done_follow_ups_are_not_overdue(client, make):
    activity = make.activity(contact_id=make.contact()["id"], follow_up_date="2026-12-01")
    assert (
        client.post(f"/api/activities/{activity['id']}/done", json={"done": True}).json()[
            "is_overdue"
        ]
        is False
    )


def test_list_is_newest_first(client, make):
    org = make.org()
    contact = make.contact(organization_id=org["id"])
    deal = make.deal(org, stage="new")
    make.activity("Older", contact_id=contact["id"], occurred_at="2026-12-20T09:00:00")
    make.activity("Newer", deal_id=deal["id"], occurred_at="2026-12-22T09:00:00")
    client.post(f"/api/deals/{deal['id']}/move", json={"stage": "qualified", "index": 0})
    listed = client.get("/api/activities").json()
    assert [a["description"] for a in listed] == ["Moved from New to Qualified", "Newer", "Older"]


def test_an_activity_names_who_added_it_and_who_last_changed_it(client, make, as_person):
    contact = make.contact()
    activity = make.activity(contact_id=contact["id"], follow_up_date="2026-12-24")
    assert (activity["added_by"], activity["changed_by"]) == ("Test", "Test")

    done = client.post(
        f"/api/activities/{activity['id']}/done",
        json={"done": True},
        headers=as_person("sam.ortiz@acme.com"),
    ).json()
    assert (done["added_by"], done["changed_by"]) == ("Test", "Sam Ortiz")
    listed = client.get("/api/activities").json()[0]
    assert (listed["added_by"], listed["changed_by"]) == ("Test", "Sam Ortiz")
