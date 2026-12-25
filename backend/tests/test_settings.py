"""Stored preferences: the colour theme."""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import delete, func, select

from backend.app.db import settings
from backend.app.main import create_app


def theme_of(client) -> str:
    response = client.get("/api/settings")
    assert response.status_code == 200
    return response.json()["theme"]


def test_a_new_database_starts_in_light(client):
    assert client.get("/api/settings").json() == {"theme": "light"}


def test_saving_dark_is_remembered(client):
    response = client.put("/api/settings", json={"theme": "dark"})

    assert response.status_code == 200
    assert response.json() == {"theme": "dark"}
    assert theme_of(client) == "dark"


def test_it_can_go_back_to_light(client):
    client.put("/api/settings", json={"theme": "dark"})
    client.put("/api/settings", json={"theme": "light"})

    assert theme_of(client) == "light"


def test_the_choice_is_still_there_after_the_app_restarts(db_path):
    with TestClient(create_app(db_path)) as first_run:
        first_run.put("/api/settings", json={"theme": "dark"})

    with TestClient(create_app(db_path)) as second_run:
        assert theme_of(second_run) == "dark"


@pytest.mark.parametrize("value", ["blue", "", "DARK", 1, True])
def test_a_theme_that_is_not_light_or_dark_is_refused(client, value):
    client.put("/api/settings", json={"theme": "dark"})

    response = client.put("/api/settings", json={"theme": value})

    assert response.status_code == 422
    assert theme_of(client) == "dark"


def test_an_update_that_names_no_preference_changes_nothing(client):
    client.put("/api/settings", json={"theme": "dark"})

    response = client.put("/api/settings", json={})

    assert response.json() == {"theme": "dark"}


def test_saving_again_changes_the_one_row_and_does_not_add_another(client, engine):
    client.put("/api/settings", json={"theme": "dark"})
    client.put("/api/settings", json={"theme": "dark"})
    client.put("/api/settings", json={"theme": "light"})

    with engine.connect() as conn:
        assert conn.execute(select(func.count()).select_from(settings)).scalar() == 1


def test_a_database_with_no_theme_row_reads_as_light(client, engine):
    with engine.begin() as conn:
        conn.execute(delete(settings))

    assert theme_of(client) == "light"


def test_the_first_save_works_when_there_is_no_theme_row(client, engine):
    with engine.begin() as conn:
        conn.execute(delete(settings))

    client.put("/api/settings", json={"theme": "dark"})

    assert theme_of(client) == "dark"
