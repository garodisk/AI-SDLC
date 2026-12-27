"""The top bar's search: part of a name, any case, up to 5 of each kind."""

import pytest


def search(client, typed: str) -> dict:
    response = client.get("/api/search", params={"q": typed})
    assert response.status_code == 200, response.text
    return response.json()


def names(results: dict, kind: str) -> list[str]:
    return [hit["name"] for hit in results[kind]]


@pytest.fixture
def acme(make):
    """One of each kind with "acme" in its name."""
    org = make.org("Acme Corp", industry="Retail")
    make.contact("Acme Jones", job_title="CTO", organization_id=org["id"])
    make.deal(org, "Rollout for ACME", stage="proposal")
    return org


# ---------- What it finds ----------


def test_part_of_a_name_in_any_case_finds_each_kind(client, acme):
    for typed in ("acme", "ACME", "AcMe", "cme"):
        results = search(client, typed)
        assert names(results, "organizations") == ["Acme Corp"], typed
        assert names(results, "contacts") == ["Acme Jones"], typed
        assert names(results, "deals") == ["Rollout for ACME"], typed


def test_a_match_can_be_anywhere_in_the_name(client, make):
    make.deal(make.org(), "Analytics platform rollout")
    assert names(search(client, "anal"), "deals") == ["Analytics platform rollout"]
    assert names(search(client, "FORM ROLL"), "deals") == ["Analytics platform rollout"]


def test_a_kind_with_no_match_is_an_empty_list(client, make):
    make.org("Northwind Labs")
    results = search(client, "northwind")
    assert names(results, "organizations") == ["Northwind Labs"]
    assert results["contacts"] == [] and results["deals"] == []
    assert search(client, "nothing like this") == {"organizations": [], "contacts": [], "deals": []}


def test_only_names_are_searched(client, make):
    org = make.org("Plain", notes="findme in the notes", website="findme.example.com")
    make.contact("Plain Person", email="findme@example.com", phone="findme", organization_id=None)
    make.deal(org, "Plain deal")
    assert search(client, "findme") == {"organizations": [], "contacts": [], "deals": []}


def test_everyones_records_are_found(client, make, as_person):
    created = client.post(
        "/api/organizations", json={"name": "Maya's company"}, headers=as_person("m@acme.com")
    )
    assert created.status_code == 201
    assert names(search(client, "maya"), "organizations") == ["Maya's company"]


# ---------- What each result carries ----------


def test_each_result_has_what_the_box_shows_and_nothing_else(client, acme):
    results = search(client, "acme")
    assert results["organizations"] == [
        {"id": acme["id"], "name": "Acme Corp", "industry": "Retail"}
    ]
    [contact] = results["contacts"]
    assert set(contact) == {"id", "name", "job_title", "organization_name"}
    assert (contact["job_title"], contact["organization_name"]) == ("CTO", "Acme Corp")
    [deal] = results["deals"]
    assert set(deal) == {"id", "name", "organization_name", "stage"}
    assert (deal["organization_name"], deal["stage"]) == ("Acme Corp", "proposal")


def test_a_contact_with_no_organization_has_none(client, make):
    make.contact("Loner")
    assert search(client, "loner")["contacts"][0]["organization_name"] is None


# ---------- How many, and in what order ----------


def test_at_most_five_of_each_kind(client, make):
    org = make.org("Widget 0")
    for number in range(1, 8):
        make.org(f"Widget {number}")
        make.contact(f"Widget {number}")
        make.deal(org, f"Widget {number}")
    results = search(client, "widget")
    assert [len(results[kind]) for kind in ("organizations", "contacts", "deals")] == [5, 5, 5]


def test_names_that_start_with_the_search_come_first_then_the_rest_alphabetically(client, make):
    for name in ("Zeta acme", "Acme Corp", "Beta ACME", "Acme Alpha", "Xacme", "acme beta"):
        make.org(name)
    assert names(search(client, "ACME"), "organizations") == [
        "Acme Alpha",
        "acme beta",
        "Acme Corp",
        "Beta ACME",
        "Xacme",
    ]


def test_the_five_are_the_best_five(client, make):
    for name in ("Zz acme", "Yy acme", "Acme 1", "Acme 2", "Acme 3", "Acme 4", "Aa acme"):
        make.org(name)
    assert names(search(client, "acme"), "organizations") == [
        "Acme 1",
        "Acme 2",
        "Acme 3",
        "Acme 4",
        "Aa acme",
    ]


# ---------- Characters that mean something to LIKE ----------


@pytest.fixture
def awkward_names(make):
    for name in ("100% Pure", "Fifty Fifty", "a_b", "axb", "Hello!", "Wow!!", "back\\slash"):
        make.org(name)


@pytest.mark.parametrize(
    "typed,expected",
    [
        ("%", ["100% Pure"]),
        ("0% p", ["100% Pure"]),
        ("_", ["a_b"]),
        ("a_b", ["a_b"]),
        ("!", ["Hello!", "Wow!!"]),
        ("!!", ["Wow!!"]),
        ("o!", ["Hello!"]),
        ("\\", ["back\\slash"]),
        ("%pure", []),
    ],
)
def test_percent_underscore_and_the_escape_character_are_plain(
    client, awkward_names, typed, expected
):
    assert names(search(client, typed), "organizations") == expected


def test_spaces_count_as_typed(client, make):
    make.deal(make.org(), "Analytics platform rollout")
    assert names(search(client, "analytics platform"), "deals") == ["Analytics platform rollout"]
    assert names(search(client, "analytics  platform"), "deals") == []
    assert names(search(client, "ytics "), "deals") == ["Analytics platform rollout"]


# ---------- Nothing to search for ----------


@pytest.mark.parametrize("typed", ["", " ", "   ", "\t"])
def test_an_empty_or_blank_search_returns_nothing(client, make, typed):
    make.org("Acme Corp")
    assert search(client, typed) == {"organizations": [], "contacts": [], "deals": []}


def test_no_search_at_all_returns_nothing(client, make):
    make.org("Acme Corp")
    assert client.get("/api/search").json() == {"organizations": [], "contacts": [], "deals": []}


def test_a_search_longer_than_any_name_returns_nothing(client, make):
    make.org("a" * 120)
    assert names(search(client, "a" * 120), "organizations") == ["a" * 120]
    assert search(client, "a" * 121)["organizations"] == []


# ---------- Case beyond ASCII ----------


def test_accented_capitals_match_their_lower_case_as_on_postgres(client, make):
    make.org("École Normale")
    make.contact("élodie Martin")
    assert names(search(client, "école"), "organizations") == ["École Normale"]
    assert names(search(client, "ÉCOLE"), "organizations") == ["École Normale"]
    assert names(search(client, "ÉLODIE"), "contacts") == ["élodie Martin"]
    assert names(search(client, "élodie"), "contacts") == ["élodie Martin"]


# ---------- Signed in only ----------


def test_search_needs_a_signed_in_person(anonymous):
    assert anonymous.get("/api/search", params={"q": "a"}).status_code == 401
