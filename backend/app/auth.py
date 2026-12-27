"""Who is signed in: reading the person out of the access token on a request.

The interface other modules build on:

- `Person(id, email)` is the signed-in person. `id` is Supabase's user id, a string.
  The name and initials shown for them come from `people.name_of` and `people.initials_of`.
- `current_person` is the FastAPI dependency that returns the `Person` for the request's
  `Authorization: Bearer <token>` header, or raises `Unauthorized`. The person comes from the
  token and from nowhere else. A router takes it with `CurrentPerson` (see `routers/__init__.py`)
  and passes it on to a module, whose write functions take `person: Person | None`. `None`
  means sample data, which has no author.
- `Unauthorized` becomes a 401 with `{"detail": "Sign in to continue."}` (or a message of its own,
  such as the test sign-in's wrong password). `KeysUnavailable`
  (Supabase's signing keys can't be fetched, and none were kept) becomes a 503, so that a blip
  in the network doesn't sign everyone out.

Two checkers turn a token into a `Person`, and the app uses one of them (see `make_checker`):

- `SupabaseChecker` checks the signature against the project's published public keys (RS256 and
  ES256), the expiry, the issuer and the audience. The keys come from a function it's given,
  so tests never use the network.
- `SelfSignedChecker` is test mode's. It accepts only tokens that this process signed itself, with
  a secret made at start-up and never written anywhere. It signs in the built-in test account.
"""

import http.client
import json
import logging
import secrets
import threading
import time
import urllib.request
import uuid
from collections.abc import Callable
from dataclasses import dataclass
from typing import Annotated, Any, Protocol

import jwt
from fastapi import Depends, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from . import config, people

logger = logging.getLogger("accountable.auth")

SIGN_IN_REQUIRED = "Sign in to continue."
TEST_EMAIL = "test@accountable.test"
TEST_PASSWORD = "test"
TOKEN_LIFETIME_SECONDS = 3600

AUDIENCE = "authenticated"  # what Supabase Auth puts in `aud` for a signed-in person
SUPABASE_ALGORITHMS = ["RS256", "ES256"]
CLOCK_SKEW_SECONDS = 10  # servers' clocks are never quite the same
TEST_ISSUER = "accountable-test"
TEST_ALGORITHM = "HS256"

KEEP_KEYS_SECONDS = 600
REFETCH_KEYS_SECONDS = 30  # at most this often when a token names a key we haven't got
RETRY_FETCH_SECONDS = 5  # after a failed fetch, so a down network doesn't hold up every request
FETCH_KEYS_TIMEOUT_SECONDS = 5
FETCH_ERRORS = (
    OSError,
    ValueError,
    TypeError,
    http.client.HTTPException,
)  # no network, or not keys


@dataclass(frozen=True)
class Person:
    id: str
    email: str


class Unauthorized(Exception):
    """401: no token, or one that isn't valid. The message is the response's `detail`."""

    def __init__(self, detail: str = SIGN_IN_REQUIRED):
        super().__init__(detail)


class KeysUnavailable(Exception):
    """503: Supabase's signing keys can't be fetched, and none were kept from before."""


class TokenChecker(Protocol):
    def check(self, token: str) -> Person:
        """The person the token is for, or raise Unauthorized."""
        ...


def _person_from(claims: dict[str, Any]) -> Person:
    subject, email = claims.get("sub"), claims.get("email")
    if not isinstance(subject, str) or not subject or not isinstance(email, str) or not email:
        raise Unauthorized()
    return Person(id=subject, email=email)


class SigningKeys:
    """Supabase's published public keys, fetched with `fetch` and kept for a while.

    `fetch` returns the key set as JSON (`{"keys": [...]}`). When a token names a key that
    isn't here, the keys are fetched again (Supabase may have rotated them), but not more often
    than every `REFETCH_KEYS_SECONDS`. If a fetch fails, the keys kept from before stay in use.
    """

    def __init__(self, fetch: Callable[[], dict], clock: Callable[[], float] = time.monotonic):
        self._fetch = fetch
        self._clock = clock
        self._lock = threading.Lock()
        self._keys: dict[str, jwt.PyJWK] = {}
        self._fetched_at: float | None = None
        self._retry_at = 0.0

    def find(self, key_id: str | None) -> jwt.PyJWK | None:
        """The key with this id, or None if Supabase doesn't publish one."""
        with self._lock:
            if self._age() >= KEEP_KEYS_SECONDS:
                self._refresh()
            if not key_id:
                return None
            if key_id not in self._keys and self._age() >= REFETCH_KEYS_SECONDS:
                self._refresh()  # Supabase may have rotated its keys
            return self._keys.get(key_id)

    def _age(self) -> float:
        return float("inf") if self._fetched_at is None else self._clock() - self._fetched_at

    def _refresh(self) -> None:
        if self._clock() < self._retry_at:  # the last try failed a moment ago
            return self._carry_on()
        try:
            published = self._fetch()
        except FETCH_ERRORS as error:
            logger.warning("Couldn't fetch Supabase's signing keys (%s).", type(error).__name__)
            self._retry_at = self._clock() + RETRY_FETCH_SECONDS
            return self._carry_on()
        self._keys = _parse_keys(published)
        self._fetched_at = self._clock()
        if not self._keys:
            logger.warning("Supabase published no signing keys, so no sign-in can be accepted.")

    def _carry_on(self) -> None:
        """After a failed fetch: go on with the keys kept from before, if there are any."""
        if not self._keys:
            raise KeysUnavailable()
        self._fetched_at = self._clock()


def _parse_keys(published: dict) -> dict[str, jwt.PyJWK]:
    keys: dict[str, jwt.PyJWK] = {}
    for entry in published.get("keys", []):
        try:
            key = jwt.PyJWK(entry)
        except jwt.PyJWTError:  # a key type we don't support is not a reason to drop the rest
            continue
        if key.key_id:
            keys[key.key_id] = key
    return keys


def fetch_published_keys(url: str) -> dict:
    """Download the key set at `url`. The settings only allow an https URL."""
    with urllib.request.urlopen(url, timeout=FETCH_KEYS_TIMEOUT_SECONDS) as response:
        published = json.load(response)
    if not isinstance(published, dict):
        raise TypeError("The signing keys aren't a JSON object.")
    return published


class SupabaseChecker:
    def __init__(self, issuer: str, keys: SigningKeys):
        self._issuer = issuer
        self._keys = keys

    def check(self, token: str) -> Person:
        try:
            key = self._keys.find(jwt.get_unverified_header(token).get("kid"))
            if key is None:
                raise Unauthorized()
            claims = jwt.decode(
                token,
                key,
                algorithms=SUPABASE_ALGORITHMS,
                audience=AUDIENCE,
                issuer=self._issuer,
                leeway=CLOCK_SKEW_SECONDS,
                options={"require": ["exp", "iss", "aud", "sub"]},
            )
        except jwt.PyJWTError:
            raise Unauthorized() from None
        return _person_from(claims)


class SelfSignedChecker:
    """Test mode's checker: tokens this process signed itself, with a secret it made at start-up."""

    def __init__(self) -> None:
        self._secret = secrets.token_urlsafe(32)

    def issue(self, email: str) -> str:
        """A token for the person with this email, good for `TOKEN_LIFETIME_SECONDS`."""
        now = int(time.time())
        claims = {
            "sub": str(uuid.uuid5(uuid.NAMESPACE_DNS, email)),  # the same person every time
            "email": email,
            "iss": TEST_ISSUER,
            "aud": AUDIENCE,
            "iat": now,
            "exp": now + TOKEN_LIFETIME_SECONDS,
        }
        return jwt.encode(claims, self._secret, algorithm=TEST_ALGORITHM)

    def check(self, token: str) -> Person:
        try:
            claims = jwt.decode(
                token,
                self._secret,
                algorithms=[TEST_ALGORITHM],
                audience=AUDIENCE,
                issuer=TEST_ISSUER,
                leeway=CLOCK_SKEW_SECONDS,
                options={"require": ["exp", "iss", "aud", "sub"]},
            )
        except jwt.PyJWTError:
            raise Unauthorized() from None
        return _person_from(claims)


def make_checker(
    app_config: config.Config, fetch_keys: Callable[[], dict] | None = None
) -> TokenChecker:
    """The checker for the app's mode. `fetch_keys` stands in for Supabase's key download."""
    if app_config.is_test:
        return SelfSignedChecker()
    fetch = fetch_keys or (lambda: fetch_published_keys(app_config.keys_url))
    return SupabaseChecker(app_config.issuer, SigningKeys(fetch))


_bearer = HTTPBearer(auto_error=False)


def current_person(
    request: Request,
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)],
) -> Person:
    """The signed-in person. Remembers them the first time their token is accepted."""
    if credentials is None:
        raise Unauthorized()
    state = request.app.state
    person = state.token_checker.check(credentials.credentials)
    if person not in state.known_people:  # one database call for each person, not each request
        people.remember(state.engine, person)
        state.known_people.add(person)
    return person
