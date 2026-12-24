"""Shared test setup.

Every test gets its own empty database, migrated to the latest version, and a
clock frozen at Wednesday 23 December 2026, 10:00.
"""

import shutil
from datetime import date, datetime

import pytest
from fastapi.testclient import TestClient

from backend.app import clock, db
from backend.app.main import create_app

NOW = datetime(2026, 12, 23, 10, 0)
TODAY = NOW.date()


@pytest.fixture(scope="session")
def migrated_template(tmp_path_factory):
    """Migrating takes a moment, so do it once and copy the file for each test."""
    path = tmp_path_factory.mktemp("template") / "template.db"
    db.migrate(path)
    return path


@pytest.fixture(autouse=True)
def frozen_clock():
    clock.freeze(NOW)
    yield
    clock.freeze(None)


@pytest.fixture
def db_path(tmp_path, migrated_template):
    path = tmp_path / "test.db"
    shutil.copy(migrated_template, path)
    return path


@pytest.fixture
def client(db_path):
    with TestClient(create_app(db_path)) as test_client:
        yield test_client


@pytest.fixture
def engine(client):
    return client.app.state.engine


class Make:
    """Creates records through the API, with sensible defaults."""

    def __init__(self, client: TestClient):
        self.client = client

    def _post(self, path: str, body: dict) -> dict:
        response = self.client.post(path, json=body)
        assert response.status_code == 201, response.text
        return response.json()

    def org(self, name: str = "Northwind Labs", **fields) -> dict:
        return self._post("/api/organizations", {"name": name, **fields})

    def contact(self, name: str = "Maya Chen", **fields) -> dict:
        return self._post("/api/contacts", {"name": name, **fields})

    def deal(self, org: dict, name: str = "Analytics platform rollout", **fields) -> dict:
        body = {
            "name": name,
            "organization_id": org["id"],
            "value": 10000,
            "close_date": "2027-01-31",
        }
        return self._post("/api/deals", {**body, **fields})

    def activity(self, description: str = "Called about the budget", **fields) -> dict:
        return self._post("/api/activities", {"type": "call", "description": description, **fields})


@pytest.fixture
def make(client):
    return Make(client)


def iso(day: date) -> str:
    return day.isoformat()
