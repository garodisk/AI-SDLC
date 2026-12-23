"""Where the database lives.

`data/accountable.db` by default. The `ACCOUNTABLE_DB` environment variable or the
`--db` option of the seed command points somewhere else, which is how the tests
keep to a database of their own.
"""

import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DEFAULT_DB = ROOT / "data" / "accountable.db"


def db_path() -> Path:
    value = os.environ.get("ACCOUNTABLE_DB")
    return Path(value).resolve() if value else DEFAULT_DB
