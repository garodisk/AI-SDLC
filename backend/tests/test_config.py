"""The settings: two modes, and a message that names a bad setting without printing its value."""

from pathlib import Path

import pytest

from backend.app import config
from backend.app.main import create_app

SECRET = "hunter2-do-not-print"
GOOD = {
    "DATABASE_URL": f"postgresql://postgres.abc:{SECRET}@aws-0-eu.pooler.supabase.com:5432/postgres",
    "SUPABASE_URL": "https://abcdefghijklmnop.supabase.co",
    "SUPABASE_PUBLISHABLE_KEY": config.PUBLISHABLE_KEY_PREFIX + "test",
}
SETTINGS = list(GOOD)


def load(**changes) -> config.Config:
    """Load from the good settings with some changed; a change of None removes the setting."""
    environ = {name: value for name, value in {**GOOD, **changes}.items() if value is not None}
    return config.load(environ)


def error_for(**changes) -> str:
    with pytest.raises(config.ConfigError) as error:
        load(**changes)
    return str(error.value)


def test_good_settings_make_a_supabase_config():
    result = load()

    assert result.mode == "supabase"
    assert not result.is_test
    assert result.publishable_key == GOOD["SUPABASE_PUBLISHABLE_KEY"]
    assert result.issuer == "https://abcdefghijklmnop.supabase.co/auth/v1"
    assert result.keys_url == "https://abcdefghijklmnop.supabase.co/auth/v1/.well-known/jwks.json"


@pytest.mark.parametrize("name", SETTINGS)
def test_a_missing_setting_is_named_and_the_others_are_not(name):
    message = error_for(**{name: None})

    assert name in message
    assert [other for other in SETTINGS if other != name and other in message] == []


@pytest.mark.parametrize("name", SETTINGS)
def test_a_blank_setting_counts_as_missing(name):
    assert name in error_for(**{name: "  "})


def test_every_missing_setting_is_named_in_one_message():
    message = str(pytest.raises(config.ConfigError, config.load, {}).value)

    assert all(name in message for name in SETTINGS)


@pytest.mark.parametrize(
    ("name", "value"),
    [
        ("DATABASE_URL", f"mysql://user:{SECRET}@host/db"),
        ("DATABASE_URL", f"sqlite:///{SECRET}.db"),
        ("DATABASE_URL", f"postgresql://user:{SECRET}@/db"),
        ("DATABASE_URL", f"not a url {SECRET}"),
        ("SUPABASE_URL", f"http://abc.supabase.co/{SECRET}"),
        ("SUPABASE_URL", f"abc.supabase.co/{SECRET}"),
        ("SUPABASE_URL", f"https://abc.supabase.co/rest/v1/{SECRET}"),
        ("SUPABASE_PUBLISHABLE_KEY", f"eyJ{SECRET}"),
    ],
)
def test_a_setting_that_looks_wrong_is_named_and_its_value_never_printed(name, value):
    message = error_for(**{name: value})

    assert name in message
    assert SECRET not in message
    assert value not in message


@pytest.mark.parametrize("scheme", ["postgres", "postgresql", "postgresql+psycopg"])
def test_the_database_url_is_made_ready_for_the_driver(scheme):
    url = GOOD["DATABASE_URL"].replace("postgresql", scheme, 1)

    assert load(DATABASE_URL=url).database == GOOD["DATABASE_URL"].replace(
        "postgresql://", "postgresql+psycopg://"
    )


def test_a_password_with_escaped_characters_comes_through_unchanged():
    url = "postgresql://postgres.abc:p%40ss%2Fword@aws-0-eu.pooler.supabase.com:5432/postgres"

    assert str(load(DATABASE_URL=url).database).endswith(
        ":p%40ss%2Fword@aws-0-eu.pooler.supabase.com:5432/postgres"
    )


def test_a_trailing_slash_on_the_project_url_is_dropped():
    assert load(SUPABASE_URL="https://abc.supabase.co/").supabase_url == "https://abc.supabase.co"


def test_the_database_is_named_without_its_password():
    label = load().database_label

    assert label == "the Supabase project at abcdefghijklmnop.supabase.co"
    assert SECRET not in label


def test_a_test_mode_database_is_named_by_its_file(tmp_path):
    environ = {"ACCOUNTABLE_TEST_MODE": "1", "ACCOUNTABLE_DB": str(tmp_path / "test.db")}

    assert config.load(environ).database_label == str(tmp_path / "test.db")


def test_showing_a_config_leaves_out_the_password_and_the_key():
    shown = f"{load()!r} {load()}"

    assert SECRET not in shown
    assert GOOD["SUPABASE_PUBLISHABLE_KEY"] not in shown


def test_test_mode_uses_the_named_sqlite_file(tmp_path):
    environ = {"ACCOUNTABLE_TEST_MODE": "1", "ACCOUNTABLE_DB": str(tmp_path / "test.db")}

    result = config.load(environ)

    assert result.is_test
    assert result.database == tmp_path / "test.db"
    assert (result.supabase_url, result.publishable_key) == (None, None)


def test_test_mode_ignores_the_supabase_settings_even_when_they_are_wrong(tmp_path):
    environ = {
        "ACCOUNTABLE_TEST_MODE": "1",
        "ACCOUNTABLE_DB": str(tmp_path / "test.db"),
        "DATABASE_URL": "garbage",
        "SUPABASE_URL": "garbage",
    }

    assert config.load(environ).database == tmp_path / "test.db"


def test_test_mode_refuses_to_start_on_render(tmp_path):
    environ = {
        "ACCOUNTABLE_TEST_MODE": "1",
        "ACCOUNTABLE_DB": str(tmp_path / "t.db"),
        "RENDER": "true",
    }

    with pytest.raises(config.ConfigError, match="Render"):
        config.load(environ)


def test_test_mode_needs_a_database_file_of_its_own():
    with pytest.raises(config.ConfigError, match="ACCOUNTABLE_DB"):
        config.load({"ACCOUNTABLE_TEST_MODE": "1"})


@pytest.mark.parametrize("value", ["0", "", "true", "yes"])
def test_only_a_one_switches_test_mode_on(value, tmp_path):
    environ = {"ACCOUNTABLE_TEST_MODE": value, "ACCOUNTABLE_DB": str(tmp_path / "t.db")}

    with pytest.raises(config.ConfigError, match="DATABASE_URL"):
        config.load(environ)


def test_the_app_stops_with_one_message_naming_the_missing_setting(monkeypatch):
    for name in (*SETTINGS, "ACCOUNTABLE_TEST_MODE", "ACCOUNTABLE_DB"):
        monkeypatch.delenv(name, raising=False)
    monkeypatch.setenv("SUPABASE_URL", GOOD["SUPABASE_URL"])
    monkeypatch.setenv("SUPABASE_PUBLISHABLE_KEY", GOOD["SUPABASE_PUBLISHABLE_KEY"])

    with pytest.raises(SystemExit) as stopped:
        create_app()

    assert "DATABASE_URL" in str(stopped.value)
    assert "SUPABASE_URL" not in str(stopped.value)


def test_the_alembic_command_line_still_finds_the_sqlite_file(monkeypatch, tmp_path):
    monkeypatch.setenv("ACCOUNTABLE_DB", str(tmp_path / "a.db"))
    assert config.db_path() == tmp_path / "a.db"
    monkeypatch.delenv("ACCOUNTABLE_DB")
    assert config.db_path() == Path(config.ROOT / "data" / "accountable.db")
