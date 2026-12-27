"""The FastAPI app.

Run it with: uvicorn backend.app.main:create_app --factory
At startup it brings the database up to the latest migration, and fills it with
the sample data if the database is new. Every route needs a signed-in person (see
auth.py) except `health`, `config` and, in test mode only, `test-sign-in`. If the frontend
has been built, the app also serves it (see `FrontendFiles`).
"""

from collections.abc import Callable
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import Depends, FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException
from starlette.responses import Response
from starlette.staticfiles import StaticFiles
from starlette.types import Scope

from . import auth, config, db, errors, seed
from .routers import (
    activities,
    contacts,
    dashboard,
    deals,
    organizations,
    pipeline,
    search,
    settings,
)
from .routers import auth as auth_routes

SIGNED_IN_ROUTERS = (
    organizations,
    contacts,
    deals,
    activities,
    pipeline,
    dashboard,
    search,
    settings,
    auth_routes,
)


class FrontendFiles(StaticFiles):
    """The built frontend. A file in the build is served as it is, and any other address gets
    `index.html`, so a refresh on `/deals/12` still works. It never answers for `/api/...`,
    where an address with no route is a 404, and a missing file under `assets/` is a 404 too,
    so a stale script isn't answered with a page of HTML. Only GET (and HEAD) are served."""

    async def get_response(self, path: str, scope: Scope) -> Response:
        first_folder = path.replace("\\", "/").split("/", 1)[0]
        if first_folder == "api":
            raise HTTPException(status_code=404)
        try:
            response = await super().get_response(path, scope)
            served = path
        except HTTPException as error:
            if error.status_code != 404 or first_folder == "assets":
                raise
            response = await super().get_response("index.html", scope)
            served = "index.html"
        if first_folder == "assets":  # their names change with their content
            response.headers["Cache-Control"] = "public, max-age=31536000, immutable"
        elif served == "index.html":  # the page that names those files must always be fresh
            response.headers["Cache-Control"] = "no-cache"
        return response


def _readable(error: dict) -> str:
    field = next(
        (str(part) for part in reversed(error["loc"]) if isinstance(part, str) and part != "body"),
        "",
    )
    message = error["msg"].removeprefix("Value error, ")
    return f"{field.replace('_', ' ').capitalize()}: {message}" if field else message


def _config_for(app_config: config.Config | Path | None) -> config.Config:
    """A path means test mode on that SQLite file, and nothing means the environment's settings."""
    if isinstance(app_config, config.Config):
        return app_config
    if app_config is not None:
        return config.in_test_mode(app_config)
    try:
        return config.load()
    except config.ConfigError as error:
        raise SystemExit(str(error)) from None  # one message, with no traceback


def create_app(
    app_config: config.Config | Path | None = None,
    *,
    fetch_keys: Callable[[], dict] | None = None,
    frontend_dir: Path | None = None,
) -> FastAPI:
    """The app for these settings. `fetch_keys` stands in for downloading Supabase's keys, and
    `frontend_dir` for the folder the frontend is built into (`config.FRONTEND_DIST`). With no
    `index.html` there, nothing is served."""
    app_config = _config_for(app_config)

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        is_new = db.is_new(app_config.database)
        db.migrate(app_config.database)
        engine = db.make_engine(app_config.database)
        if is_new:
            with engine.begin() as conn:
                seed.fill(conn)
        app.state.engine = engine
        yield
        engine.dispose()

    # No interactive docs or OpenAPI route where the data is real: they'd be an open way in.
    app = FastAPI(
        title="Accountable",
        version="0.1.0",
        lifespan=lifespan,
        generate_unique_id_function=lambda route: route.name,  # operation ids like get_deal
        docs_url="/docs" if app_config.is_test else None,
        redoc_url="/redoc" if app_config.is_test else None,
        openapi_url="/openapi.json" if app_config.is_test else None,
    )
    app.state.config = app_config
    app.state.token_checker = auth.make_checker(app_config, fetch_keys)
    app.state.known_people = set()

    @app.exception_handler(auth.Unauthorized)
    def unauthorized_handler(_request: Request, exc: auth.Unauthorized) -> JSONResponse:
        return JSONResponse(
            {"detail": str(exc)}, status_code=401, headers={"WWW-Authenticate": "Bearer"}
        )

    @app.exception_handler(auth.KeysUnavailable)
    def keys_unavailable_handler(_request: Request, _exc: auth.KeysUnavailable) -> JSONResponse:
        return JSONResponse(
            {"detail": "Couldn't check your sign-in just now. Try again in a moment."},
            status_code=503,
        )

    for error, status in ((errors.NotFound, 404), (errors.Invalid, 422), (errors.Conflict, 409)):

        def handler(_request: Request, exc: Exception, status: int = status) -> JSONResponse:
            return JSONResponse({"detail": str(exc)}, status_code=status)

        app.add_exception_handler(error, handler)

    @app.exception_handler(RequestValidationError)
    def validation_handler(_request: Request, exc: RequestValidationError) -> JSONResponse:
        return JSONResponse(
            {"detail": " ".join(_readable(e) for e in exc.errors())}, status_code=422
        )

    for module in SIGNED_IN_ROUTERS:
        app.include_router(
            module.router, prefix="/api", dependencies=[Depends(auth.current_person)]
        )
    app.include_router(auth_routes.open_router, prefix="/api")
    if app_config.is_test:
        app.include_router(auth_routes.test_mode_router, prefix="/api")

    @app.get("/api/health", tags=["health"])
    def health() -> dict[str, str]:
        return {"status": "ok"}

    build_dir = frontend_dir or config.FRONTEND_DIST
    if (build_dir / "index.html").is_file():  # last, so every route above comes first
        app.mount("/", FrontendFiles(directory=build_dir), name="frontend")

    return app
