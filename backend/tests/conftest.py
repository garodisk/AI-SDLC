"""Shared test setup.

Every test gets its own empty database, migrated to the latest version, and a
clock frozen at Wednesday 23 December 2026, 10:00.

The app runs in test mode, so nothing here touches Supabase or the network.
- `client` is signed in as the built-in test account, so a test writes `client.get(...)` as
  before. `anonymous` sends no token.
- `sign_in(test_client, email)` makes a client send everything as that person, and
  `token_for(email)` and `as_person(email)` (fixtures) give one person's token, or the
  header for a single request, so a test can be two people.
"""

import shutil
import time
import uuid
from datetime import date, datetime
from typing import cast

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec, rsa
from fastapi import FastAPI
from fastapi.testclient import TestClient
from jwt.algorithms import ECAlgorithm, RSAAlgorithm

from backend.app import auth, clock, config, db
from backend.app.main import create_app

NOW = datetime(2026, 12, 23, 10, 0)
TODAY = NOW.date()

SUPABASE_URL = "https://abcdefghijklmnop.supabase.co"
SUPABASE_ISSUER = f"{SUPABASE_URL}/auth/v1"


@pytest.fixture(scope="session")
def migrated_template(tmp_path_factory):
    """Migrating takes a moment, so do it once and copy the file for each test."""
    path = tmp_path_factory.mktemp("template") / "template.db"
    db.migrate(path)
    return path


@pytest.fixture(autouse=True)
def no_frontend_build(monkeypatch, tmp_path):
    """Whether a real `frontend/dist` exists on this computer must not change any test."""
    monkeypatch.setattr(config, "FRONTEND_DIST", tmp_path / "no-build")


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


def bearer(test_client: TestClient, email: str) -> dict[str, str]:
    """The header that makes a request come from the person with this email."""
    app = cast(FastAPI, test_client.app)
    token = app.state.token_checker.issue(email)
    return {"Authorization": f"Bearer {token}"}


def sign_in(test_client: TestClient, email: str = auth.TEST_EMAIL) -> TestClient:
    """Make every request from `test_client` come from the person with this email."""
    test_client.headers.update(bearer(test_client, email))
    return test_client


@pytest.fixture
def client(db_path):
    with TestClient(create_app(db_path)) as test_client:
        yield sign_in(test_client)


@pytest.fixture
def anonymous(client):
    """The same app as `client`, with nobody signed in."""
    return TestClient(client.app)


@pytest.fixture
def token_for(client):
    return lambda email: bearer(client, email)["Authorization"].removeprefix("Bearer ")


@pytest.fixture
def as_person(client):
    return lambda email: bearer(client, email)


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


class SupabaseStandIn:
    """Signs tokens the way Supabase Auth does, with a key made once for the whole test run,
    and publishes the matching public key, so a test never needs the network."""

    def __init__(self, algorithm: str, key_id: str):
        self.algorithm = algorithm
        self.key_id = key_id
        if algorithm == "ES256":
            self._private_key = ec.generate_private_key(ec.SECP256R1())
            jwk = ECAlgorithm.to_jwk(self._private_key.public_key(), as_dict=True)
        else:
            self._private_key = rsa.generate_private_key(65537, 2048)
            jwk = RSAAlgorithm.to_jwk(self._private_key.public_key(), as_dict=True)
        self.jwks = {"keys": [{**jwk, "kid": key_id, "alg": algorithm, "use": "sig"}]}

    def token(self, email: str | None = "maya.chen@acme.com", **claims) -> str:
        """A good token for `email`. A claim given as a keyword replaces the usual one, and
        None leaves it out."""
        now = int(time.time())
        usual = {
            "iss": SUPABASE_ISSUER,
            "aud": auth.AUDIENCE,
            "sub": str(uuid.uuid5(uuid.NAMESPACE_DNS, email or "no email")),
            "email": email,
            "role": "authenticated",
            "iat": now,
            "exp": now + 3600,
        }
        merged = {**usual, **claims}
        return jwt.encode(
            {name: value for name, value in merged.items() if value is not None},
            self._private_key,
            algorithm=self.algorithm,
            headers={"kid": self.key_id},
        )


@pytest.fixture(scope="session")
def supabase():
    return SupabaseStandIn("ES256", "key-1")


@pytest.fixture(scope="session")
def supabase_rsa():
    return SupabaseStandIn("RS256", "key-2")


@pytest.fixture
def supabase_config(db_path):
    """Supabase mode, with the SQLite file standing in for the Postgres database."""
    return config.Config(
        mode="supabase",
        database=db_path,
        supabase_url=SUPABASE_URL,
        publishable_key="sb_publishable_test",
    )


@pytest.fixture
def supabase_client(supabase_config, supabase):
    """An app in Supabase mode, nobody signed in. Its keys come from `supabase`."""
    app = create_app(supabase_config, fetch_keys=lambda: supabase.jwks)
    with TestClient(app) as test_client:
        yield test_client
