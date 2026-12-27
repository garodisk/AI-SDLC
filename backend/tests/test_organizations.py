def test_create_read_update_delete(client, make):
    org = make.org(
        "Northwind Labs", website="northwindlabs.com", industry="Software", notes="Data team of 40"
    )
    assert org["website"] == "https://northwindlabs.com"
    assert org["contacts"] == [] and org["deals"] == []

    fetched = client.get(f"/api/organizations/{org['id']}").json()
    assert fetched["name"] == "Northwind Labs" and fetched["industry"] == "Software"

    updated = client.put(
        f"/api/organizations/{org['id']}",
        json={"name": "Northwind Labs Inc", "website": "http://nw.io"},
    ).json()
    assert updated["name"] == "Northwind Labs Inc"
    assert updated["website"] == "http://nw.io"
    assert updated["industry"] is None

    assert client.delete(f"/api/organizations/{org['id']}").status_code == 204
    assert client.get(f"/api/organizations/{org['id']}").status_code == 404


def test_name_is_required_and_limited(client):
    assert client.post("/api/organizations", json={"name": "  "}).status_code == 422
    assert client.post("/api/organizations", json={}).status_code == 422
    assert client.post("/api/organizations", json={"name": "x" * 121}).status_code == 422
    assert client.post("/api/organizations", json={"name": "x" * 120}).status_code == 201


def test_industry_comes_from_the_list(client):
    assert (
        client.post("/api/organizations", json={"name": "A", "industry": "Farming"}).status_code
        == 422
    )
    assert (
        client.post("/api/organizations", json={"name": "A", "industry": ""}).json()["industry"]
        is None
    )


def test_list_has_counts_and_open_value(client, make):
    org = make.org("Atlas Financial")
    other = make.org("Bluestem Bank")
    make.contact("Hannah Becker", organization_id=org["id"])
    make.contact("Ravi Menon", organization_id=org["id"])
    make.deal(org, "Open one", value=20000, stage="proposal")
    make.deal(org, "Open two", value=5000, stage="new")
    make.deal(org, "Closed", value=99000, stage="won")

    rows = {row["name"]: row for row in client.get("/api/organizations").json()}
    assert rows["Atlas Financial"]["contact_count"] == 2
    assert rows["Atlas Financial"]["open_deal_count"] == 2
    assert rows["Atlas Financial"]["open_value"] == 25000
    assert rows["Bluestem Bank"]["contact_count"] == 0
    assert rows["Bluestem Bank"]["open_value"] == 0
    assert list(rows) == ["Atlas Financial", "Bluestem Bank"]
    assert other["id"] != org["id"]


def test_page_lists_contacts_and_deals_open_first(client, make):
    org = make.org()
    make.contact("Dan Whitaker", organization_id=org["id"])
    make.deal(org, "Won earlier", stage="won", close_date="2026-01-10")
    make.deal(org, "Still open", stage="qualified", close_date="2027-03-01")
    page = client.get(f"/api/organizations/{org['id']}").json()
    assert [c["name"] for c in page["contacts"]] == ["Dan Whitaker"]
    assert [d["name"] for d in page["deals"]] == ["Still open", "Won earlier"]


def test_missing_id_is_404(client):
    for method in ("get", "delete"):
        response = getattr(client, method)("/api/organizations/999")
        assert response.status_code == 404
        assert response.json()["detail"] == "That organization doesn't exist."
    assert client.put("/api/organizations/999", json={"name": "A"}).status_code == 404


def test_the_list_and_the_page_name_who_added_and_last_changed_it(client, make, as_person):
    org = make.org()
    client.put(
        f"/api/organizations/{org['id']}",
        json={"name": "Renamed"},
        headers=as_person("maya.chen@acme.com"),
    )
    listed = client.get("/api/organizations").json()[0]
    page = client.get(f"/api/organizations/{org['id']}").json()
    for record in (listed, page):
        assert (record["added_by"], record["changed_by"]) == ("Test", "Maya Chen")


def test_what_the_page_lists_names_its_authors_too(client, make):
    org = make.org()
    make.contact(organization_id=org["id"])
    make.deal(org)
    page = client.get(f"/api/organizations/{org['id']}").json()
    for record in (*page["contacts"], *page["deals"]):
        assert (record["added_by"], record["changed_by"]) == ("Test", "Test")


def test_a_website_must_fit_its_column_with_the_scheme_added(client):
    def post(website):
        return client.post("/api/organizations", json={"name": "A", "website": website})

    assert post("a" * 292).status_code == 201  # "https://" + 292 is the 300 the column holds
    assert post("a" * 293).status_code == 422
    assert post("https://" + "a" * 292).status_code == 201
    assert post("https://" + "a" * 293).status_code == 422
    assert "Website" in post("a" * 293).json()["detail"]
