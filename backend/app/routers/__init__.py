"""The JSON API. Routers only deal with HTTP: each opens a transaction and calls
the matching module. There's no SQL here."""

from typing import Annotated

from fastapi import Depends, Request
from sqlalchemy import Engine

from ..auth import Person, current_person


def _engine(request: Request) -> Engine:
    return request.app.state.engine


DB = Annotated[Engine, Depends(_engine)]
CurrentPerson = Annotated[Person, Depends(current_person)]
