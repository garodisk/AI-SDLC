def test_bad_input_gives_a_readable_detail(client):
    response = client.post("/api/organizations", json={"name": "x" * 121})
    assert response.status_code == 422
    assert response.json()["detail"] == "Name: String should have at most 120 characters"


def test_wrong_types_are_422(client):
    assert (
        client.post(
            "/api/deals",
            json={"name": "A", "organization_id": "x", "value": 1, "close_date": "soon"},
        ).status_code
        == 422
    )


def test_unknown_ids_are_404(client):
    for path in ("/api/organizations/999", "/api/contacts/999", "/api/deals/999"):
        response = client.get(path)
        assert response.status_code == 404
        assert response.json()["detail"].endswith("doesn't exist.")
    assert (
        client.put(
            "/api/activities/999",
            json={"type": "note", "description": "x", "occurred_at": "2026-12-01T09:00:00"},
        ).status_code
        == 404
    )


def test_health(client):
    assert client.get("/api/health").json() == {"status": "ok"}
