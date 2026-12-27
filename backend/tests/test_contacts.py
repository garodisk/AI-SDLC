def test_crud(client, make):
    org = make.org()
    contact = make.contact(
        "Maya Chen",
        email="maya@northwind.com",
        phone="+1 415 555 0101",
        job_title="CTO",
        organization_id=org["id"],
    )
    assert contact["status"] == "lead"
    assert contact["organization_name"] == "Northwind Labs"

    updated = client.put(
        f"/api/contacts/{contact['id']}",
        json={"name": "Maya Chen", "status": "qualified", "email": ""},
    ).json()
    assert updated["status"] == "qualified"
    assert updated["email"] is None
    assert updated["organization_id"] is None

    assert client.delete(f"/api/contacts/{contact['id']}").status_code == 204
    assert client.get(f"/api/contacts/{contact['id']}").status_code == 404


def test_new_contacts_start_as_lead(make):
    assert make.contact()["status"] == "lead"


def test_email_format_is_checked(client):
    response = client.post("/api/contacts", json={"name": "A", "email": "not-an-email"})
    assert response.status_code == 422
    assert "Email" in response.json()["detail"]


def test_filter_by_status(client, make):
    make.contact("Lead One")
    make.contact("Qualified One", status="qualified")
    make.contact("Customer One", status="customer")
    make.contact("Customer Two", status="customer")

    def names(status):
        return [c["name"] for c in client.get(f"/api/contacts?status={status}").json()]

    assert names("lead") == ["Lead One"]
    assert names("customer") == ["Customer One", "Customer Two"]
    assert len(client.get("/api/contacts").json()) == 4
    assert client.get("/api/contacts?status=vip").status_code == 422


def test_organization_is_optional_but_must_exist(client):
    assert client.post("/api/contacts", json={"name": "Solo"}).json()["organization_name"] is None
    response = client.post("/api/contacts", json={"name": "A", "organization_id": 999})
    assert response.status_code == 422


def test_page_shows_their_deals(client, make):
    org = make.org()
    contact = make.contact(organization_id=org["id"])
    make.deal(org, "Their deal", contact_id=contact["id"])
    make.deal(org, "Someone else's")
    page = client.get(f"/api/contacts/{contact['id']}").json()
    assert [d["name"] for d in page["deals"]] == ["Their deal"]
    assert page["timeline"] == []


def test_the_list_and_the_page_name_who_added_and_last_changed_them(client, make, as_person):
    contact = make.contact()
    client.put(
        f"/api/contacts/{contact['id']}",
        json={"name": "Maya Chen", "status": "qualified"},
        headers=as_person("sam.ortiz@acme.com"),
    )
    listed = client.get("/api/contacts?status=qualified").json()[0]
    page = client.get(f"/api/contacts/{contact['id']}").json()
    for record in (listed, page):
        assert (record["added_by"], record["changed_by"]) == ("Test", "Sam Ortiz")


def test_a_phone_number_must_fit_its_column(client):
    assert client.post("/api/contacts", json={"name": "A", "phone": "1" * 60}).status_code == 201
    assert client.post("/api/contacts", json={"name": "A", "phone": "1" * 61}).status_code == 422
