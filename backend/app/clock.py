"""The date and time, in local time, in one place so tests can freeze them."""

from datetime import date, datetime

_frozen: datetime | None = None


def now() -> datetime:
    return _frozen if _frozen is not None else datetime.now().replace(microsecond=0)


def today() -> date:
    return now().date()


def freeze(moment: datetime | None) -> None:
    """Fix the clock at `moment`, or let it run again with None."""
    global _frozen
    _frozen = moment
