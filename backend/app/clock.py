"""The date and time, in one place so tests can freeze them.

Every time the app stores is UTC, kept in a naive datetime with no microseconds, so servers in
different time zones (a computer, Render) write the same way into one database. The API sends
them with a `Z` (see `UtcDateTime` in schemas.py) and the browser shows them in its own zone.
A calendar date is different: `today()` is the date in the server's time zone, as the spec says.
"""

from datetime import UTC, date, datetime

_frozen: datetime | None = None


def now() -> datetime:
    """The current time in UTC, naive. A frozen moment is taken to be UTC."""
    if _frozen is not None:
        return _frozen
    return datetime.now(UTC).replace(tzinfo=None, microsecond=0)


def today() -> date:
    """The calendar date in the server's time zone, or the frozen moment's date."""
    return _frozen.date() if _frozen is not None else date.today()


def as_stored(moment: datetime) -> datetime:
    """A time to store: converted to UTC if it has an offset, taken as UTC if it has none."""
    if moment.tzinfo is not None:
        moment = moment.astimezone(UTC).replace(tzinfo=None)
    return moment.replace(microsecond=0)


def freeze(moment: datetime | None) -> None:
    """Fix the clock at `moment` (UTC if naive), or let it run again with None."""
    global _frozen
    _frozen = moment
