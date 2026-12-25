"""The FastAPI app.

Run it with: uvicorn backend.app.main:create_app --factory
At startup it brings the database up to the latest migration, and fills it with
the sample data if the database is new.
"""

from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from . import config, db, errors, seed
from .routers import activities, contacts, dashboard, deals, organizations, pipeline, settings


def _readable(error: dict) -> str:
    field = next(
        (str(part) for part in reversed(error["loc"]) if isinstance(part, str) and part != "body"),
        "",
    )
    message = error["msg"].removeprefix("Value error, ")
    return f"{field.replace('_', ' ').capitalize()}: {message}" if field else message


def create_app(db_path: Path | None = None) -> FastAPI:
    @asynccontextmanager
    async def lifespan(app: FastAPI):
        path = db_path or config.db_path()
        is_new = not path.exists()
        db.migrate(path)
        engine = db.make_engine(path)
        if is_new:
            with engine.begin() as conn:
                seed.fill(conn)
        app.state.engine = engine
        yield
        engine.dispose()

    app = FastAPI(
        title="Accountable",
        version="0.1.0",
        lifespan=lifespan,
        generate_unique_id_function=lambda route: route.name,  # operation ids like get_deal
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

    for module in (organizations, contacts, deals, activities, pipeline, dashboard, settings):
        app.include_router(module.router, prefix="/api")

    @app.get("/api/health", tags=["health"])
    def health() -> dict[str, str]:
        return {"status": "ok"}

    return app
