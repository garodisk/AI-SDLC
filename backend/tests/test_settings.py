"""A person's stored preferences: the colour theme, kept apart for each person."""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import event, func, select
from sqlalchemy.exc import IntegrityError

from backend.app import people, settings
from backend.app.auth import Person
from backend.app.db import settings as settings_table
from backend.app.main import create_app
from backend.app.schemas import SettingsUpdate

from .conftest import sign_in

MAYA = "maya.chen@acme.com"
DEV = "dev@acme.com"


def theme_of(client, **request) -> str:
    response = client.get("/api/settings", **request)
    assert response.status_code == 200
    return response.json()["theme"]


def test_light_is_the_default(client):
    assert client.get("/api/settings").json() == {"theme": "light"}


@pytest.mark.parametrize("theme", ["light", "dark", "system"])
def test_each_choice_is_saved_and_remembered(client, theme):
    client.put("/api/settings", json={"theme": "dark" if theme == "light" else "light"})

    response = client.put("/api/settings", json={"theme": theme})

    assert response.status_code == 200
    assert response.json() == {"theme": theme}
    assert theme_of(client) == theme


def test_the_choice_is_still_there_after_the_app_restarts(db_path):
    with TestClient(create_app(db_path)) as first_run:
        sign_in(first_run).put("/api/settings", json={"theme": "system"})

    with TestClient(create_app(db_path)) as second_run:
        assert theme_of(sign_in(second_run)) == "system"


@pytest.mark.parametrize("value", ["blue", "", "DARK", "System ", 1, True, ["dark"]])
def test_a_theme_that_is_not_light_dark_or_system_is_refused(client, value):
    client.put("/api/settings", json={"theme": "dark"})

    response = client.put("/api/settings", json={"theme": value})

    assert response.status_code == 422
    assert theme_of(client) == "dark"


def test_an_update_that_names_no_preference_changes_nothing(client):
    client.put("/api/settings", json={"theme": "dark"})

    response = client.put("/api/settings", json={})

    assert response.json() == {"theme": "dark"}


def test_a_null_theme_counts_as_no_preference_and_changes_nothing(client):
    client.put("/api/settings", json={"theme": "dark"})

    response = client.put("/api/settings", json={"theme": None})

    assert response.json() == {"theme": "dark"}


def test_saving_again_changes_the_one_row_and_does_not_add_another(client, engine):
    for theme in ("dark", "dark", "system", "light"):
        client.put("/api/settings", json={"theme": theme})

    with engine.connect() as conn:
        assert conn.execute(select(func.count()).select_from(settings_table)).scalar() == 1


def test_each_person_has_their_own_theme(client, as_person):
    client.put("/api/settings", json={"theme": "dark"}, headers=as_person(MAYA))
    client.put("/api/settings", json={"theme": "system"}, headers=as_person(DEV))

    assert theme_of(client, headers=as_person(MAYA)) == "dark"
    assert theme_of(client, headers=as_person(DEV)) == "system"
    assert theme_of(client) == "light"  # the test account never chose


def test_one_persons_change_never_shows_for_another_in_either_direction(client, as_person):
    maya, dev = as_person(MAYA), as_person(DEV)

    client.put("/api/settings", json={"theme": "dark"}, headers=maya)
    assert theme_of(client, headers=dev) == "light"

    client.put("/api/settings", json={"theme": "system"}, headers=dev)
    assert theme_of(client, headers=maya) == "dark"

    client.put("/api/settings", json={"theme": "light"}, headers=maya)
    assert theme_of(client, headers=dev) == "system"


def test_a_request_cannot_name_another_person_to_save_for(client, as_person):
    client.put(
        f"/api/settings?person_id=someone-else&email={DEV}",
        json={"theme": "dark", "person_id": "someone-else", "email": DEV},
        headers={**as_person(MAYA), "X-Person-Id": "someone-else"},
    )

    assert theme_of(client, headers=as_person(MAYA)) == "dark"
    assert theme_of(client, headers=as_person(DEV)) == "light"


def test_the_rows_are_kept_under_the_persons_id(client, engine, as_person):
    client.put("/api/settings", json={"theme": "dark"}, headers=as_person(MAYA))
    maya_id = client.get("/api/me", headers=as_person(MAYA)).json()["id"]

    with engine.connect() as conn:
        rows = conn.execute(
            select(settings_table.c.person_id, settings_table.c.key, settings_table.c.value)
        ).all()

    assert rows == [(maya_id, "theme", "dark")]


def test_without_a_token_the_settings_are_refused(anonymous):
    assert anonymous.get("/api/settings").status_code == 401
    assert anonymous.put("/api/settings", json={"theme": "dark"}).status_code == 401


def test_a_save_that_races_another_of_the_same_person_changes_that_row(engine):
    """The other request's row lands between our update (which found none) and our insert."""
    maya = Person("p-1", MAYA)
    people.remember(engine, maya)
    raced = []

    @event.listens_for(engine, "before_cursor_execute")
    def other_request_saves_first(_conn, cursor, statement, _params, _context, _many):
        if statement.startswith("SAVEPOINT") and not raced:
            raced.append(True)
            cursor.execute(
                "INSERT INTO settings VALUES (?, 'theme', 'dark', '2026-12-23 10:00:00', '2026-12-23 10:00:00')",
                (maya.id,),
            )

    with engine.begin() as conn:
        settings.save(conn, maya.id, SettingsUpdate(theme="system"))
        assert settings.read(conn, maya.id) == {"theme": "system"}

    assert raced
    with engine.connect() as conn:
        assert conn.execute(select(func.count()).select_from(settings_table)).scalar() == 1


def test_saving_for_someone_who_is_not_a_person_is_an_error_not_a_silent_nothing(engine):
    with pytest.raises(IntegrityError, match="FOREIGN KEY"), engine.begin() as conn:
        settings.save(conn, "nobody", SettingsUpdate(theme="dark"))
