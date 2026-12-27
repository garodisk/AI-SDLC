"""Serving the built frontend: the app for every address but `/api`, and nothing without a build."""

import asyncio

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select

from backend.app import config
from backend.app.db import organizations
from backend.app.main import create_app

from .conftest import sign_in

PAGE = "<!doctype html><title>Accountable</title><div id='root'>THE APP</div>"
SECRET = "TOP SECRET, NOT PART OF THE BUILD"


@pytest.fixture
def build(tmp_path):
    """A small built frontend, with a secret file next to it that must never be served."""
    folder = tmp_path / "site" / "dist"
    (folder / "assets").mkdir(parents=True)
    (folder / "index.html").write_text(PAGE)
    (folder / "assets" / "index-3f9a.js").write_text("console.log('app');")
    (folder / "assets" / "index-77be.css").write_text("body { margin: 0; }")
    (folder / "favicon.svg").write_text("<svg xmlns='http://www.w3.org/2000/svg'/>")
    (folder.parent / "secret.txt").write_text(SECRET)
    (folder.parent / ".env").write_text(SECRET)
    return folder


@pytest.fixture
def web(db_path, build):
    """The app with a build to serve, and nobody signed in."""
    with TestClient(create_app(db_path, frontend_dir=build)) as test_client:
        yield test_client


def served_the_app(response) -> bool:
    return (
        response.status_code == 200
        and response.headers["content-type"].startswith("text/html")
        and "THE APP" in response.text
    )


def is_a_404_with_a_detail(response) -> bool:
    return (
        response.status_code == 404
        and response.headers["content-type"].startswith("application/json")
        and isinstance(response.json()["detail"], str)
    )


# ---------- with a build ----------


@pytest.mark.parametrize("path", ["/", "/deals/12", "/pipeline", "/contacts?status=lead", "/nope"])
def test_every_address_that_is_not_a_file_or_the_api_gets_the_app(web, path):
    assert served_the_app(web.get(path))


def test_a_file_in_the_build_is_served_as_that_file_with_its_content_type(web):
    script = web.get("/assets/index-3f9a.js")
    style = web.get("/assets/index-77be.css")
    icon = web.get("/favicon.svg")

    assert (script.text, script.headers["content-type"].split(";")[0]) in {
        ("console.log('app');", "text/javascript"),
        ("console.log('app');", "application/javascript"),
    }
    assert style.headers["content-type"].startswith("text/css")
    assert icon.headers["content-type"].startswith("image/svg+xml")


def test_a_missing_file_under_assets_is_a_404_not_the_page(web):
    assert is_a_404_with_a_detail(web.get("/assets/index-old1.js"))
    assert is_a_404_with_a_detail(web.get("/assets/"))


def test_the_page_is_always_checked_again_and_the_named_files_are_kept_for_good(web):
    assert web.get("/").headers["cache-control"] == "no-cache"
    assert web.get("/deals/12").headers["cache-control"] == "no-cache"
    assert "immutable" in web.get("/assets/index-3f9a.js").headers["cache-control"]


def test_a_file_the_browser_already_has_is_not_sent_again(web):
    etag = web.get("/assets/index-3f9a.js").headers["etag"]

    assert web.get("/assets/index-3f9a.js", headers={"If-None-Match": etag}).status_code == 304


@pytest.mark.parametrize("method", ["GET", "POST", "PUT", "PATCH", "DELETE"])
@pytest.mark.parametrize(
    "path",
    [
        "/api/nothing",
        "/api/organizations/1/nothing",
        "/api/docs",
        "/api/openapi.json",
        "/api",
        "/api/",
    ],
)
def test_an_unknown_api_address_is_a_404_with_a_detail_never_the_page(web, method, path):
    response = web.request(method, path)

    assert is_a_404_with_a_detail(response)
    assert "THE APP" not in response.text


def test_an_unknown_api_address_is_a_404_signed_in_too(db_path, build):
    with TestClient(create_app(db_path, frontend_dir=build)) as test_client:
        response = sign_in(test_client).get("/api/nothing")

    assert is_a_404_with_a_detail(response)


def test_the_api_still_answers_as_it_did(web):
    assert web.get("/api/health").json() == {"status": "ok"}
    assert web.get("/api/config").json()["mode"] == "test"


def test_the_api_still_needs_a_token_and_the_app_does_not(web):
    assert served_the_app(web.get("/"))
    assert web.get("/assets/index-3f9a.js").status_code == 200

    for path in ("/api/organizations", "/api/me", "/api/settings", "/api/search?q=a"):
        response = web.get(path)
        assert response.status_code == 401, path
        assert response.json() == {"detail": "Sign in to continue."}


def test_signed_in_the_api_works_beside_the_app(db_path, build):
    with TestClient(create_app(db_path, frontend_dir=build)) as test_client:
        signed_in = sign_in(test_client)

        assert signed_in.get("/api/organizations").json() == []
        assert served_the_app(signed_in.get("/organizations"))


@pytest.mark.parametrize("method", ["POST", "PUT", "PATCH", "DELETE"])
@pytest.mark.parametrize("path", ["/", "/deals/12", "/organizations", "/assets/index-3f9a.js"])
def test_only_reading_is_served_so_nothing_here_writes_data(db_path, build, method, path):
    app = create_app(db_path, frontend_dir=build)
    with TestClient(app) as test_client:
        response = sign_in(test_client).request(method, path, json={"name": "Written by mistake"})

        assert response.status_code == 405
        with app.state.engine.connect() as conn:
            assert conn.execute(select(func.count()).select_from(organizations)).scalar() == 0


def test_a_head_request_is_served_like_a_get_without_the_body(web):
    response = web.head("/deals/12")

    assert response.status_code == 200
    assert response.content == b""


# ---------- nothing outside the build can be reached ----------

ESCAPES = [
    "/%2e%2e/secret.txt",
    "/..%2fsecret.txt",
    "/%2e%2e%2fsecret.txt",
    "/assets/%2e%2e/%2e%2e/secret.txt",
    "/assets/..%2f..%2fsecret.txt",
    "/..%5csecret.txt",
    "/%2e%2e%5csecret.txt",
    "//secret.txt",
    "/%2fsecret.txt",
    "/etc/passwd",
    "//etc/passwd",
    "/%2fetc%2fpasswd",
    "/assets//etc/passwd",
    "/.env",
    "/..%2f.env",
    "/index.html%00.txt",
]


@pytest.mark.parametrize("path", ESCAPES)
def test_no_address_reaches_a_file_outside_the_build(web, path):
    response = web.get(path)

    assert SECRET not in response.text
    assert "root:" not in response.text
    assert response.status_code in (200, 400, 404)


@pytest.mark.parametrize("path", ["/../secret.txt", "/assets/../../secret.txt", "/a/../../.env"])
def test_nor_does_an_address_that_a_browser_would_tidy_up_but_another_client_may_send(web, path):
    """A browser or httpx removes the dots before sending, but curl --path-as-is does not."""
    body: list[bytes] = []
    requests = iter([{"type": "http.request", "body": b"", "more_body": False}])

    async def receive():
        if (message := next(requests, None)) is not None:
            return message
        await asyncio.Event().wait()  # the client stays until the response is done

    async def send(message):
        body.append(message.get("body", b""))

    scope = {
        "type": "http",
        "asgi": {"version": "3.0"},
        "http_version": "1.1",
        "method": "GET",
        "scheme": "http",
        "path": path,
        "raw_path": path.encode(),
        "query_string": b"",
        "root_path": "",
        "headers": [(b"host", b"testserver")],
        "client": ("127.0.0.1", 50000),
        "server": ("testserver", 80),
    }
    asyncio.run(web.app(scope, receive, send))

    sent = b"".join(body)
    assert sent  # the app answered
    assert SECRET.encode() not in sent


def test_the_check_for_a_leak_does_catch_one(web, build):
    (build / "oops.txt").write_text(SECRET)  # a secret that really is in the build is served

    assert SECRET in web.get("/oops.txt").text


def test_a_symlink_in_the_build_to_a_file_outside_it_is_not_followed(web, build):
    (build / "assets" / "link.txt").symlink_to(build.parent / "secret.txt")

    response = web.get("/assets/link.txt")

    assert SECRET not in response.text
    assert response.status_code == 404


# ---------- without a build ----------


def test_with_no_build_folder_nothing_is_served_and_the_api_is_as_before(db_path, tmp_path):
    with TestClient(create_app(db_path, frontend_dir=tmp_path / "nothing-here")) as test_client:
        assert test_client.get("/").status_code == 404
        assert test_client.get("/deals/12").status_code == 404
        assert test_client.get("/assets/index-3f9a.js").status_code == 404
        assert test_client.get("/api/health").json() == {"status": "ok"}
        assert test_client.get("/api/organizations").status_code == 401
        assert test_client.get("/api/nothing").status_code == 404


def test_a_folder_with_no_index_page_is_not_a_build(db_path, build):
    (build / "index.html").unlink()

    with TestClient(create_app(db_path, frontend_dir=build)) as test_client:
        assert test_client.get("/").status_code == 404
        assert test_client.get("/assets/index-3f9a.js").status_code == 404


def test_by_default_the_tests_serve_nothing_whatever_is_built_on_this_computer(client):
    assert client.get("/").status_code == 404


def test_without_a_folder_given_the_app_looks_where_vite_builds(monkeypatch, tmp_path, db_path):
    """`create_app()` with no folder looks in `config.FRONTEND_DIST`."""
    site = tmp_path / "default-dist"
    site.mkdir()
    (site / "index.html").write_text(PAGE)
    monkeypatch.setattr(config, "FRONTEND_DIST", site)

    with TestClient(create_app(db_path)) as test_client:
        assert served_the_app(test_client.get("/deals/12"))


def test_supabase_mode_serves_the_app_but_not_the_interactive_docs(
    supabase_config, supabase, build
):
    app = create_app(supabase_config, fetch_keys=lambda: supabase.jwks, frontend_dir=build)

    with TestClient(app) as test_client:
        for path in ("/docs", "/redoc", "/openapi.json", "/api/docs", "/api/openapi.json"):
            response = test_client.get(path)
            assert "swagger" not in response.text.lower(), path
            assert '"openapi"' not in response.text, path
        assert served_the_app(test_client.get("/deals/12"))
