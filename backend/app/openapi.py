"""Write the API's OpenAPI description to a file, without starting a server.

    python -m backend.app.openapi frontend/src/api/openapi.json

`npm run api:types` runs this, then turns the file into TypeScript types.
"""

import json
import sys
from pathlib import Path

from .main import create_app


def describe() -> str:
    return json.dumps(create_app().openapi(), indent=2, sort_keys=True) + "\n"


if __name__ == "__main__":
    Path(sys.argv[1]).write_text(describe(), encoding="utf-8")
