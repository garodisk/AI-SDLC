"""Write the API's OpenAPI description to a file, without starting a server.

    python -m backend.app.openapi frontend/src/api/openapi.json

`npm run api:types` runs this, then turns the file into TypeScript types. It needs no
settings and no network: the app is described in test mode, whose routes are a superset
of Supabase mode's (it adds `test-sign-in`), and its database is never opened.
"""

import json
import sys
from pathlib import Path

from . import config
from .main import create_app


def describe() -> str:
    app = create_app(config.in_test_mode(Path("never-opened.db")))
    return json.dumps(app.openapi(), indent=2, sort_keys=True) + "\n"


if __name__ == "__main__":
    Path(sys.argv[1]).write_text(describe(), encoding="utf-8")
