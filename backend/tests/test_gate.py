"""The gate: every route needs a signed-in person, except the few that are open on purpose."""

import re

import pytest
from fastapi.routing import iter_route_contexts
from fastapi.testclient import TestClient

from backend.app.main import create_app

OPEN = {("GET", "/api/health"), ("GET", "/api/config"), ("POST", "/api/test-sign-in")}
DOCS = {"/openapi.json", "/docs", "/docs/oauth2-redirect", "/redoc"}  # test mode only


def routes_of(app) -> list[tuple[str, str]]:
    """Every method and path the app answers, through every router that was included."""
    return [
        (method, path)
        for route in iter_route_contexts(app.routes)
        if (path := route.path) and path not in DOCS
        for method in sorted(route.methods or ())
        if method != "HEAD"
    ]


def asked_without_a_token(client, method: str, path: str):
    return client.request(method, re.sub(r"\{[^}]+\}", "1", path))


@pytest.fixture
def with_a_build(db_path, tmp_path):
    """Test mode with a built frontend to serve."""
    (tmp_path / "dist").mkdir()
    (tmp_path / "dist" / "index.html").write_text("<div>THE APP</div>")
    with TestClient(create_app(db_path, frontend_dir=tmp_path / "dist")) as test_client:
        yield test_client


@pytest.fixture(params=["test mode", "supabase mode", "with a build"])
def client_with_no_token(request):
    fixture = {
        "test mode": "anonymous",
        "supabase mode": "supabase_client",
        "with a build": "with_a_build",
    }[request.param]
    return request.getfixturevalue(fixture)


def test_every_route_but_the_open_ones_answers_401_with_no_token(client_with_no_token):
    routes = routes_of(client_with_no_token.app)
    assert len(routes) > 30, "the walk found too few routes to mean anything"

    answers = {
        (method, path): asked_without_a_token(client_with_no_token, method, path)
        for method, path in routes
        if (method, path) not in OPEN
    }

    not_refused = [route for route, answer in answers.items() if answer.status_code != 401]
    assert not_refused == []
    assert {answer.json()["detail"] for answer in answers.values()} == {"Sign in to continue."}


def test_every_route_but_the_open_ones_answers_401_to_a_bad_token(client_with_no_token):
    headers = {"Authorization": "Bearer not-a-token"}

    not_refused = [
        (method, path)
        for method, path in routes_of(client_with_no_token.app)
        if (method, path) not in OPEN
        and client_with_no_token.request(
            method, re.sub(r"\{[^}]+\}", "1", path), headers=headers
        ).status_code
        != 401
    ]

    assert not_refused == []


def test_the_open_routes_answer_with_no_token(client_with_no_token):
    assert client_with_no_token.get("/api/health").json() == {"status": "ok"}
    assert client_with_no_token.get("/api/config").status_code == 200


def test_the_open_routes_are_those_in_the_spec(anonymous, supabase_client):
    in_test_mode = set(routes_of(anonymous.app))
    in_supabase_mode = set(routes_of(supabase_client.app))

    assert OPEN <= in_test_mode
    assert OPEN - {("POST", "/api/test-sign-in")} <= in_supabase_mode
    assert ("POST", "/api/test-sign-in") not in in_supabase_mode


def test_the_interactive_docs_and_the_openapi_description_are_not_served_in_supabase_mode(
    supabase_client,
):
    for path in ("/docs", "/redoc", "/openapi.json"):
        assert supabase_client.get(path).status_code == 404, path


def test_the_openapi_description_can_still_be_made_in_supabase_mode(supabase_client):
    assert "/api/me" in supabase_client.app.openapi()["paths"]


def test_a_signed_in_person_gets_through_the_gate(client):
    assert client.get("/api/organizations").status_code == 200
    assert client.get("/api/settings").status_code == 200


def test_the_built_frontend_is_the_one_open_thing_outside_the_list_above(with_a_build, anonymous):
    """The built frontend is a mount, not a route with a method, so the walk above never sees it.
    It holds no data and has to load before anyone has a token. Nothing else is like it."""
    mounted = [
        route.name for route in iter_route_contexts(with_a_build.app.routes) if not route.methods
    ]
    mounted_without_a_build = [
        route.name for route in iter_route_contexts(anonymous.app.routes) if not route.methods
    ]

    assert mounted == ["frontend"]
    assert mounted_without_a_build == []
