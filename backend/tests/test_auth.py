"""Checking tokens: Supabase's, against its published keys, and test mode's own."""

import io
import json
import logging
import time

import jwt
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from backend.app import auth
from backend.app.auth import KeysUnavailable, Person, SigningKeys, SupabaseChecker, Unauthorized
from backend.app.db import people as people_table
from backend.app.main import create_app

from .conftest import SUPABASE_ISSUER, SupabaseStandIn

EMAIL = "maya.chen@acme.com"


def keys_of(*stand_ins: SupabaseStandIn) -> SigningKeys:
    return SigningKeys(lambda: {"keys": [key for one in stand_ins for key in one.jwks["keys"]]})


@pytest.fixture
def checker(supabase, supabase_rsa):
    return SupabaseChecker(SUPABASE_ISSUER, keys_of(supabase, supabase_rsa))


def expired(supabase):
    return supabase.token(exp=int(time.time()) - 3600)


def signed_by_another_key(supabase):
    impostor = SupabaseStandIn("ES256", supabase.key_id)  # same key id, a different key
    return impostor.token()


def named_key_is_unknown(_supabase):
    return SupabaseStandIn("ES256", "nobody-published-this").token()


def algorithm_none(supabase):
    claims = jwt.decode(supabase.token(), options={"verify_signature": False})
    return jwt.encode(claims, "", algorithm="none", headers={"kid": supabase.key_id})


def symmetric_with_a_published_key_id(supabase):
    claims = jwt.decode(supabase.token(), options={"verify_signature": False})
    return jwt.encode(claims, "x" * 40, algorithm="HS256", headers={"kid": supabase.key_id})


REFUSED = {
    "empty": lambda supabase: "",
    "malformed": lambda supabase: "not.a.token",
    "expired": expired,
    "wrong issuer": lambda supabase: supabase.token(iss="https://evil.supabase.co/auth/v1"),
    "wrong audience": lambda supabase: supabase.token(aud="anon"),
    "no subject": lambda supabase: supabase.token(sub=None),
    "no email": lambda supabase: supabase.token(email=None),
    "no expiry": lambda supabase: supabase.token(exp=None),
    "issued in the future": lambda supabase: supabase.token(iat=int(time.time()) + 3600),
    "wrong signature": signed_by_another_key,
    "unknown key": named_key_is_unknown,
    "algorithm none": algorithm_none,
    "symmetric algorithm": symmetric_with_a_published_key_id,
}


def test_a_good_token_gives_the_person(checker, supabase):
    person = checker.check(supabase.token(EMAIL))

    assert person.email == EMAIL
    assert (
        person.id == jwt.decode(supabase.token(EMAIL), options={"verify_signature": False})["sub"]
    )


def test_both_rs256_and_es256_tokens_are_accepted(checker, supabase, supabase_rsa):
    assert checker.check(supabase.token(EMAIL)).email == EMAIL
    assert checker.check(supabase_rsa.token(EMAIL)).email == EMAIL


def test_a_few_seconds_of_clock_difference_are_forgiven(checker, supabase):
    now = int(time.time())

    assert checker.check(supabase.token(iat=now + 5, exp=now + 3600))
    assert checker.check(supabase.token(exp=now - 5))


@pytest.mark.parametrize("make_token", REFUSED.values(), ids=REFUSED.keys())
def test_a_token_that_is_not_good_is_refused(checker, supabase, make_token):
    with pytest.raises(Unauthorized):
        checker.check(make_token(supabase))


@pytest.mark.parametrize("make_token", REFUSED.values(), ids=REFUSED.keys())
def test_the_api_answers_401_to_a_token_that_is_not_good(supabase_client, supabase, make_token):
    response = supabase_client.get(
        "/api/me", headers={"Authorization": f"Bearer {make_token(supabase)}"}
    )

    assert response.status_code == 401
    assert response.json() == {"detail": "Sign in to continue."}


def test_a_token_with_a_name_and_an_email_shows_them_through_me(supabase_client, supabase):
    response = supabase_client.get(
        "/api/me", headers={"Authorization": f"Bearer {supabase.token(EMAIL)}"}
    )

    assert response.status_code == 200
    assert response.json() == {
        "id": jwt.decode(supabase.token(EMAIL), options={"verify_signature": False})["sub"],
        "email": EMAIL,
        "name": "Maya Chen",
        "initials": "MC",
    }


@pytest.mark.parametrize("header", [None, "", "Bearer", "Bearer ", "Basic abc", "abc", "Token abc"])
def test_a_missing_or_malformed_header_is_a_401(supabase_client, header):
    headers = {} if header is None else {"Authorization": header}

    response = supabase_client.get("/api/me", headers=headers)

    assert response.status_code == 401
    assert response.json() == {"detail": "Sign in to continue."}
    assert response.headers["www-authenticate"] == "Bearer"


def test_who_is_signed_in_comes_from_the_token_alone(supabase_client, supabase):
    response = supabase_client.request(
        "GET",
        "/api/me",
        params={"email": "boss@acme.com", "id": "someone-else", "person": "boss@acme.com"},
        json={"email": "boss@acme.com", "id": "someone-else"},
        headers={
            "Authorization": f"Bearer {supabase.token(EMAIL)}",
            "X-User-Email": "boss@acme.com",
            "X-Person-Id": "someone-else",
        },
    )

    assert response.json()["email"] == EMAIL


def test_a_person_is_remembered_the_first_time_their_token_is_accepted(supabase_client, supabase):
    header = {"Authorization": f"Bearer {supabase.token(EMAIL)}"}
    supabase_client.get("/api/me", headers=header)
    supabase_client.get("/api/me", headers=header)
    supabase_client.get("/api/me", headers={"Authorization": "Bearer nonsense"})

    with supabase_client.app.state.engine.connect() as conn:
        assert conn.execute(select(people_table.c.email)).scalars().all() == [EMAIL]


def test_a_changed_email_is_updated_on_the_next_request(supabase_client, supabase):
    same_person = {"sub": "11111111-1111-1111-1111-111111111111"}
    for email in (EMAIL, "maya.lee@acme.com"):
        token = supabase.token(email, **same_person)
        supabase_client.get("/api/me", headers={"Authorization": f"Bearer {token}"})

    with supabase_client.app.state.engine.connect() as conn:
        assert conn.execute(select(people_table.c.email)).scalars().all() == ["maya.lee@acme.com"]


def test_the_config_shows_how_to_sign_in_to_supabase(supabase_client):
    response = supabase_client.get("/api/config")

    assert response.json() == {
        "mode": "supabase",
        "supabase_url": "https://abcdefghijklmnop.supabase.co",
        "publishable_key": "sb_publishable_test",
    }


def test_the_test_sign_in_does_not_exist_in_supabase_mode(supabase_client):
    response = supabase_client.post(
        "/api/test-sign-in", json={"email": auth.TEST_EMAIL, "password": auth.TEST_PASSWORD}
    )

    assert response.status_code == 404


def test_a_test_mode_token_is_no_good_in_supabase_mode(supabase_client, client):
    token = client.app.state.token_checker.issue(auth.TEST_EMAIL)

    response = supabase_client.get("/api/me", headers={"Authorization": f"Bearer {token}"})

    assert response.status_code == 401


# ---------- test mode ----------


def sign_in(client, **changes):
    body = {"email": auth.TEST_EMAIL, "password": auth.TEST_PASSWORD, **changes}
    return client.post("/api/test-sign-in", json=body)


def test_the_test_account_signs_in_and_the_token_works(anonymous):
    response = sign_in(anonymous)

    assert response.status_code == 200
    assert response.json()["expires_in"] == 3600
    me = anonymous.get(
        "/api/me", headers={"Authorization": f"Bearer {response.json()['access_token']}"}
    )
    assert me.json() == {
        "id": me.json()["id"],
        "email": "test@accountable.test",
        "name": "Test",
        "initials": "T",
    }


@pytest.mark.parametrize(
    "changes",
    [
        {"password": "wrong"},
        {"password": ""},
        {"password": "Test"},
        {"email": "someone@acme.com"},
        {"email": "TEST@accountable.test"},
        {"email": "someone@acme.com", "password": "wrong"},
    ],
)
def test_the_test_sign_in_takes_the_test_account_and_nothing_else(anonymous, changes):
    response = sign_in(anonymous, **changes)

    assert response.status_code == 401
    assert response.json() == {"detail": "That email and password don't match."}


def test_the_test_sign_in_needs_an_email_and_a_password(anonymous):
    assert anonymous.post("/api/test-sign-in", json={"email": auth.TEST_EMAIL}).status_code == 422


def test_the_config_says_test_mode_and_holds_nothing_for_supabase(anonymous):
    assert anonymous.get("/api/config").json() == {
        "mode": "test",
        "supabase_url": None,
        "publishable_key": None,
    }


def test_each_start_has_a_secret_of_its_own(anonymous, tmp_path):
    other_start = create_app(tmp_path / "other.db")
    token = other_start.state.token_checker.issue(auth.TEST_EMAIL)

    response = anonymous.get("/api/me", headers={"Authorization": f"Bearer {token}"})

    assert response.status_code == 401


def test_test_mode_refuses_a_token_that_supabase_would_sign(anonymous, supabase):
    response = anonymous.get("/api/me", headers={"Authorization": f"Bearer {supabase.token()}"})

    assert response.status_code == 401


def test_an_expired_test_mode_token_is_refused(client, monkeypatch):
    monkeypatch.setattr(auth, "TOKEN_LIFETIME_SECONDS", -60)
    token = client.app.state.token_checker.issue(auth.TEST_EMAIL)

    response = client.get("/api/me", headers={"Authorization": f"Bearer {token}"})

    assert response.status_code == 401


# ---------- the signing keys ----------


class Fetches:
    """A stand-in for downloading the keys, that counts and can be made to fail or change."""

    def __init__(self, published):
        self.published = published
        self.count = 0
        self.fail = False

    def __call__(self):
        self.count += 1
        if self.fail:
            raise ConnectionError("no network")
        return self.published


class Clock:
    def __init__(self):
        self.now = 1000.0

    def __call__(self):
        return self.now


@pytest.fixture
def clock():
    return Clock()


def test_the_keys_are_fetched_once_and_kept_for_a_while(supabase, clock):
    fetches = Fetches(supabase.jwks)
    keys = SigningKeys(fetches, clock)

    for _ in range(5):
        assert keys.find(supabase.key_id)
    assert fetches.count == 1

    clock.now += auth.KEEP_KEYS_SECONDS
    assert keys.find(supabase.key_id)
    assert fetches.count == 2


def test_a_key_that_supabase_has_just_added_is_found(supabase, supabase_rsa, clock):
    fetches = Fetches(supabase.jwks)
    keys = SigningKeys(fetches, clock)
    assert keys.find(supabase_rsa.key_id) is None

    fetches.published = {"keys": supabase.jwks["keys"] + supabase_rsa.jwks["keys"]}
    clock.now += auth.REFETCH_KEYS_SECONDS

    assert keys.find(supabase_rsa.key_id)


def test_unknown_keys_do_not_make_the_server_fetch_again_and_again(supabase, clock):
    fetches = Fetches(supabase.jwks)
    keys = SigningKeys(fetches, clock)

    for _ in range(20):
        assert keys.find("made-up") is None
    assert fetches.count == 1


def test_a_token_with_no_key_id_is_refused(supabase, clock):
    keys = SigningKeys(Fetches(supabase.jwks), clock)

    assert keys.find(None) is None


def test_keys_that_cannot_be_fetched_at_first_mean_503_not_401(supabase, supabase_config):
    fetches = Fetches(supabase.jwks)
    fetches.fail = True
    app = create_app(supabase_config, fetch_keys=fetches)

    with TestClient(app) as client:
        response = client.get("/api/me", headers={"Authorization": f"Bearer {supabase.token()}"})

    assert response.status_code == 503
    assert "Try again" in response.json()["detail"]


def test_a_failed_fetch_is_not_tried_again_for_every_request(supabase, clock):
    fetches = Fetches(supabase.jwks)
    fetches.fail = True
    keys = SigningKeys(fetches, clock)

    for _ in range(5):
        with pytest.raises(KeysUnavailable):
            keys.find(supabase.key_id)
    assert fetches.count == 1

    fetches.fail = False
    clock.now += auth.RETRY_FETCH_SECONDS
    assert keys.find(supabase.key_id)


def test_the_keys_from_before_carry_on_when_a_fetch_fails(supabase, clock):
    fetches = Fetches(supabase.jwks)
    keys = SigningKeys(fetches, clock)
    assert keys.find(supabase.key_id)

    fetches.fail = True
    clock.now += auth.KEEP_KEYS_SECONDS

    assert keys.find(supabase.key_id)


def test_no_published_keys_refuses_every_token_and_says_so_without_values(
    supabase, supabase_client, caplog
):
    app = supabase_client.app
    app.state.token_checker = SupabaseChecker(SUPABASE_ISSUER, SigningKeys(lambda: {"keys": []}))
    token = supabase.token()

    with caplog.at_level(logging.WARNING, logger="accountable.auth"):
        response = supabase_client.get("/api/me", headers={"Authorization": f"Bearer {token}"})

    assert response.status_code == 401
    assert "no signing keys" in caplog.text
    assert token not in caplog.text


def test_an_unusable_key_does_not_hide_the_others(supabase):
    published = {"keys": [{"kty": "unheard-of", "kid": "odd"}, *supabase.jwks["keys"]]}

    assert SigningKeys(lambda: published).find(supabase.key_id)


def test_a_person_is_a_value():
    assert Person("a", "b@c.d") == Person("a", "b@c.d")
    assert len({Person("a", "b@c.d"), Person("a", "b@c.d")}) == 1


def test_the_published_keys_are_downloaded_from_the_url_given(monkeypatch, supabase):
    asked = []

    def urlopen(url, timeout):
        asked.append((url, timeout))
        return io.BytesIO(json.dumps(supabase.jwks).encode())

    monkeypatch.setattr(auth.urllib.request, "urlopen", urlopen)

    assert auth.fetch_published_keys("https://abc.supabase.co/keys") == supabase.jwks
    assert asked == [("https://abc.supabase.co/keys", auth.FETCH_KEYS_TIMEOUT_SECONDS)]


def test_something_that_is_not_a_key_set_is_not_taken_for_one(monkeypatch):
    monkeypatch.setattr(auth.urllib.request, "urlopen", lambda url, timeout: io.BytesIO(b"[1]"))

    with pytest.raises(TypeError):
        auth.fetch_published_keys("https://abc.supabase.co/keys")
