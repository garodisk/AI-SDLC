def test_newest_first(client, make):
    contact = make.contact()
    make.activity("Older", contact_id=contact["id"], occurred_at="2026-12-01T09:00:00")
    make.activity("Newest", contact_id=contact["id"], occurred_at="2026-12-22T09:00:00")
    make.activity("Middle", contact_id=contact["id"], occurred_at="2026-12-10T09:00:00")
    timeline = client.get(f"/api/contacts/{contact['id']}").json()["timeline"]
    assert [a["description"] for a in timeline] == ["Newest", "Middle", "Older"]


def test_a_deals_timeline_has_its_own_entries_only(client, make):
    org = make.org()
    contact = make.contact(organization_id=org["id"])
    deal = make.deal(org, contact_id=contact["id"])
    other = make.deal(org, "Other deal")
    make.activity("On the deal", deal_id=deal["id"])
    make.activity("On the other deal", deal_id=other["id"])
    make.activity("On the contact", contact_id=contact["id"])
    timeline = client.get(f"/api/deals/{deal['id']}").json()["timeline"]
    assert [a["description"] for a in timeline] == ["On the deal"]


def test_a_contacts_timeline_adds_their_deals(client, make):
    org = make.org()
    contact = make.contact(organization_id=org["id"])
    theirs = make.deal(org, "Their deal", contact_id=contact["id"], stage="new")
    not_theirs = make.deal(org, "Not theirs")
    make.activity("On the contact", contact_id=contact["id"], occurred_at="2026-12-20T09:00:00")
    make.activity("On their deal", deal_id=theirs["id"], occurred_at="2026-12-21T09:00:00")
    make.activity("On another deal", deal_id=not_theirs["id"])
    client.post(f"/api/deals/{theirs['id']}/move", json={"stage": "qualified", "index": 0})
    timeline = client.get(f"/api/contacts/{contact['id']}").json()["timeline"]
    assert [(a["description"], a["deal_name"]) for a in timeline] == [
        ("Moved from New to Qualified", "Their deal"),
        ("On their deal", "Their deal"),
        ("On the contact", None),
    ]


def test_each_entry_names_who_added_it(client, make, as_person):
    org = make.org()
    contact = make.contact(organization_id=org["id"])
    deal = make.deal(org, contact_id=contact["id"])
    make.activity(
        "Logged by the test person", deal_id=deal["id"], occurred_at="2026-12-21T09:00:00"
    )
    client.post(
        f"/api/deals/{deal['id']}/move",
        json={"stage": "qualified", "index": 0},
        headers=as_person("sam.ortiz@acme.com"),
    )
    for path in (f"/api/deals/{deal['id']}", f"/api/contacts/{contact['id']}"):
        timeline = client.get(path).json()["timeline"]
        assert [(a["description"], a["added_by"]) for a in timeline] == [
            ("Moved from New to Qualified", "Sam Ortiz"),
            ("Logged by the test person", "Test"),
        ]
