from typing import Literal

from fastapi import APIRouter, Request
from pydantic import BaseModel

from .. import auth, people
from ..auth import Unauthorized
from . import CurrentPerson

# Only the signed-in routes take the sign-in check (see main.py), so the open ones are apart.
router = APIRouter(tags=["auth"])
open_router = APIRouter(tags=["auth"])
test_mode_router = APIRouter(tags=["auth"])


class ClientConfig(BaseModel):
    """What the browser needs to sign in. The last two are null in test mode."""

    mode: Literal["supabase", "test"]
    supabase_url: str | None
    publishable_key: str | None


class Me(BaseModel):
    id: str
    email: str
    name: str
    initials: str


class TestAccount(BaseModel):
    email: str
    password: str


class AccessToken(BaseModel):
    access_token: str
    expires_in: int


@open_router.get("/config", response_model=ClientConfig)
def get_config(request: Request):
    config = request.app.state.config
    return {
        "mode": config.mode,
        "supabase_url": config.supabase_url,
        "publishable_key": config.publishable_key,
    }


@router.get("/me", response_model=Me)
def get_me(person: CurrentPerson):
    return {
        "id": person.id,
        "email": person.email,
        "name": people.name_of(person.email),
        "initials": people.initials_of(person.email),
    }


@test_mode_router.post("/test-sign-in", response_model=AccessToken)
def test_sign_in(account: TestAccount, request: Request):
    """Sign in the built-in test account. Only registered in test mode."""
    if (account.email, account.password) != (auth.TEST_EMAIL, auth.TEST_PASSWORD):
        raise Unauthorized("That email and password don't match.")
    token = request.app.state.token_checker.issue(auth.TEST_EMAIL)
    return {"access_token": token, "expires_in": auth.TOKEN_LIFETIME_SECONDS}
