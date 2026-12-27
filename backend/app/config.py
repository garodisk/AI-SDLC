"""Where the app's settings come from: the environment, in one of two modes.

- **Supabase mode** (the default) needs three settings: `DATABASE_URL`, `SUPABASE_URL`
  and `SUPABASE_PUBLISHABLE_KEY`.
- **Test mode** (`ACCOUNTABLE_TEST_MODE=1`) uses the SQLite file named by `ACCOUNTABLE_DB`
  and ignores the three Supabase settings. It refuses to start where `RENDER` is set.

A setting that is missing or looks wrong stops the app with one message that names it.
No message ever contains a value, since the database URL holds a password.
"""

import os
from collections.abc import Callable, Mapping
from dataclasses import dataclass
from pathlib import Path
from typing import Literal
from urllib.parse import urlsplit

from sqlalchemy.engine import make_url
from sqlalchemy.exc import ArgumentError

ROOT = Path(__file__).resolve().parents[2]
DEFAULT_DB = ROOT / "data" / "accountable.db"
FRONTEND_DIST = ROOT / "frontend" / "dist"  # where `vite build` puts the built frontend

Mode = Literal["supabase", "test"]

POSTGRES_DRIVER = "postgresql+psycopg"
PUBLISHABLE_KEY_PREFIX = "sb_publishable_"


class ConfigError(Exception):
    """A setting is missing or looks wrong. The message names it and holds no value."""


@dataclass(frozen=True, repr=False)
class Config:
    """The settings the app runs with.

    `database` is the Postgres URL, ready for the driver, or in test mode the SQLite file.
    """

    mode: Mode
    database: Path | str
    supabase_url: str | None = None
    publishable_key: str | None = None

    def __repr__(self) -> str:  # a repr would print the database password
        return f"Config(mode={self.mode!r})"

    @property
    def is_test(self) -> bool:
        return self.mode == "test"

    @property
    def database_label(self) -> str:
        """Where the data lives, in words that are safe to print: the Supabase project's
        address, or the SQLite file."""
        if self.is_test or self.supabase_url is None:
            return str(self.database)
        return f"the Supabase project at {urlsplit(self.supabase_url).hostname}"

    @property
    def issuer(self) -> str:
        """The `iss` of every token Supabase Auth signs for this project."""
        return f"{self.supabase_url}/auth/v1"

    @property
    def keys_url(self) -> str:
        """Where Supabase publishes the public keys its tokens are signed with."""
        return f"{self.issuer}/.well-known/jwks.json"


def in_test_mode(database: Path) -> Config:
    """Test mode on a SQLite file, for the tests and for describing the API."""
    return Config(mode="test", database=database)


def load(environ: Mapping[str, str] | None = None) -> Config:
    """The settings from the environment (or from `environ`), or ConfigError."""
    environ = os.environ if environ is None else environ
    if environ.get("ACCOUNTABLE_TEST_MODE") == "1":
        return _load_test(environ)
    return _load_supabase(environ)


def db_path() -> Path:
    """The SQLite file named by `ACCOUNTABLE_DB`, else `data/accountable.db`.

    Only for tools that work on a SQLite file by itself (the Alembic command line).
    The app takes its database from `load()`.
    """
    value = os.environ.get("ACCOUNTABLE_DB")
    return Path(value).resolve() if value else DEFAULT_DB


def _load_test(environ: Mapping[str, str]) -> Config:
    if "RENDER" in environ:
        raise ConfigError("Test mode can't run on Render. Remove ACCOUNTABLE_TEST_MODE.")
    database = environ.get("ACCOUNTABLE_DB", "").strip()
    if not database:
        raise ConfigError("ACCOUNTABLE_DB is missing. Test mode needs a database file of its own.")
    return in_test_mode(Path(database).resolve())


def _load_supabase(environ: Mapping[str, str]) -> Config:
    problems: list[str] = []
    database = _setting(environ, "DATABASE_URL", _driver_url, problems)
    supabase_url = _setting(environ, "SUPABASE_URL", _project_url, problems)
    key = _setting(environ, "SUPABASE_PUBLISHABLE_KEY", _publishable_key, problems)
    if problems or database is None:
        raise ConfigError("Can't start. " + " ".join(problems))
    return Config(
        mode="supabase", database=database, supabase_url=supabase_url, publishable_key=key
    )


def _setting(
    environ: Mapping[str, str],
    name: str,
    clean: Callable[[str], str | None],
    problems: list[str],
) -> str | None:
    """The cleaned value of one setting, or None after adding what's wrong with it."""
    raw = environ.get(name, "").strip()
    if not raw:
        problems.append(f"{name} is missing.")
        return None
    cleaned = clean(raw)
    if cleaned is None:
        problems.append(f"{name} doesn't look right. See docs/specs/deployment.md.")
    return cleaned


def _driver_url(raw: str) -> str | None:
    """The Postgres URL with the driver this app uses (psycopg), whichever scheme it came with."""
    try:
        url = make_url(raw)
    except ArgumentError:  # its message would quote the value
        return None
    if url.get_backend_name() not in ("postgres", "postgresql") or not url.host:
        return None
    return url.set(drivername=POSTGRES_DRIVER).render_as_string(hide_password=False)


def _project_url(raw: str) -> str | None:
    parts = urlsplit(raw)
    if parts.scheme != "https" or not parts.hostname or parts.path not in ("", "/"):
        return None
    if parts.query or parts.fragment:
        return None
    return f"https://{parts.netloc}"


def _publishable_key(raw: str) -> str | None:
    return raw if raw.startswith(PUBLISHABLE_KEY_PREFIX) else None
