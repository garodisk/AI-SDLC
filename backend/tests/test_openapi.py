from backend.app import config
from backend.app.openapi import describe

COMMITTED = config.ROOT / "frontend" / "src" / "api" / "openapi.json"


def test_frontend_types_are_up_to_date():
    assert COMMITTED.exists(), "Run `npm run api:types` to generate the frontend's API types."
    assert COMMITTED.read_text(encoding="utf-8") == describe(), (
        "The API changed. Run `npm run api:types` to update the frontend's types."
    )
