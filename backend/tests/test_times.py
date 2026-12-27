"""Times are UTC: stored without an offset, sent with a `Z`, and taken in with or without one.

The clock is frozen at 23 December 2026, 10:00 UTC. Calendar dates (a close date, a follow-up
date) are not times, so they have no offset and no `Z`.
"""

import re
import time
from datetime import UTC, date, datetime, timedelta

import pytest
from sqlalchemy import select

from backend.app import clock
from backend.app.db import activities

from .conftest import NOW

UTC_TIME = re.compile(r"^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$")
NOON_ON_THE_22ND = "2026-12-22T09:00:00Z"
MOMENT_ON_THE_22ND = datetime(2026, 12, 22, 9, 0)


def stored_time(engine, activity_id: int) -> datetime:
    with engine.connect() as conn:
        query = select(activities.c.occurred_at).where(activities.c.id == activity_id)
        return conn.execute(query).scalar_one()


def times_in(data):
    """Every created_at, updated_at and occurred_at anywhere in a response."""
    if isinstance(data, list):
        for item in data:
            yield from times_in(item)
    elif isinstance(data, dict):
        for key, value in data.items():
            if key in ("created_at", "updated_at", "occurred_at"):
                yield value
            else:
                yield from times_in(value)


# ---------- What goes out ----------


def test_every_time_the_api_sends_is_utc_with_a_z(client, make):
    org = make.org()
    contact = make.contact(organization_id=org["id"])
    deal = make.deal(org, contact_id=contact["id"])
    make.activity(deal_id=deal["id"], follow_up_date="2026-12-24")
    client.post(f"/api/deals/{deal['id']}/move", json={"stage": "qualified", "index": 0})
    reads = [
        "/api/organizations",
        f"/api/organizations/{org['id']}",
        "/api/contacts",
        f"/api/contacts/{contact['id']}",
        "/api/deals?filter=all",
        f"/api/deals/{deal['id']}",
        "/api/activities",
        "/api/pipeline",
        "/api/dashboard",
    ]
    for path in reads:
        found = list(times_in(client.get(path).json()))
        assert found, path
        assert all(UTC_TIME.match(moment) for moment in found), (path, found)


def test_the_created_and_updated_times_of_each_record_end_in_z(make):
    org = make.org()
    contact = make.contact()
    activity = make.activity(contact_id=contact["id"])
    for record in (org, contact, make.deal(org), activity):
        assert record["created_at"] == record["updated_at"] == "2026-12-23T10:00:00Z"


def test_calendar_dates_are_sent_as_they_are(make):
    org = make.org()
    deal = make.deal(org, close_date="2027-01-31")
    activity = make.activity(deal_id=deal["id"], follow_up_date="2026-12-28")
    assert deal["close_date"] == "2027-01-31"
    assert activity["follow_up_date"] == "2026-12-28"


def test_the_entry_for_a_stage_change_has_a_utc_time(client, make):
    deal = make.deal(make.org())
    client.post(f"/api/deals/{deal['id']}/move", json={"stage": "qualified", "index": 0})
    entry = client.get(f"/api/deals/{deal['id']}").json()["timeline"][0]
    assert entry["type"] == "stage_change"
    assert entry["occurred_at"] == "2026-12-23T10:00:00Z"


# ---------- What comes in ----------


@pytest.mark.parametrize(
    "given",
    [
        "2026-12-22T20:00:00+11:00",  # Sydney
        "2026-12-22T04:00:00-05:00",  # New York
        "2026-12-22T09:00:00Z",
        "2026-12-22T09:00:00+00:00",
        "2026-12-22T09:00:00",  # no offset: taken as UTC
        "2026-12-22T09:00:00.987654",  # no one logs a microsecond
    ],
)
def test_a_logged_time_is_stored_as_utc_whatever_offset_it_came_with(client, engine, make, given):
    activity = make.activity(contact_id=make.contact()["id"], occurred_at=given)
    assert activity["occurred_at"] == NOON_ON_THE_22ND
    assert stored_time(engine, activity["id"]) == MOMENT_ON_THE_22ND


def test_an_edited_time_is_converted_the_same_way(client, engine, make):
    activity = make.activity(contact_id=make.contact()["id"])
    body = {
        "type": "note",
        "description": "Edited",
        "occurred_at": "2026-12-22T20:00:00+11:00",
    }
    edited = client.put(f"/api/activities/{activity['id']}", json=body).json()
    assert edited["occurred_at"] == NOON_ON_THE_22ND
    assert stored_time(engine, activity["id"]) == MOMENT_ON_THE_22ND


def test_a_note_logged_now_in_another_zone_is_not_in_the_future(client, make):
    contact = make.contact()
    for zone_time in (
        "2026-12-23T21:00:00+11:00",  # Sydney
        "2026-12-23T05:00:00-05:00",  # New York
        "2026-12-23T10:00:00Z",
    ):
        make.activity(f"At {zone_time}", contact_id=contact["id"], occurred_at=zone_time)
    recent = client.get("/api/dashboard").json()["recent_activity"]
    assert len(recent) == 3


def test_a_note_a_minute_ahead_in_another_zone_is_still_in_the_future(client, make):
    contact = make.contact()
    for zone_time in ("2026-12-23T21:01:00+11:00", "2026-12-23T05:01:00-05:00"):
        make.activity(f"At {zone_time}", contact_id=contact["id"], occurred_at=zone_time)
    assert client.get("/api/dashboard").json()["recent_activity"] == []


# ---------- The clock ----------


def test_now_is_utc_without_microseconds_whatever_zone_the_server_is_in(monkeypatch):
    if not hasattr(time, "tzset"):
        pytest.skip("needs Unix time zones")
    monkeypatch.setenv("TZ", "Pacific/Auckland")  # 12 or 13 hours ahead of UTC
    time.tzset()
    try:
        clock.freeze(None)
        moment = clock.now()
        assert moment.tzinfo is None and moment.microsecond == 0
        assert abs(moment - datetime.now(UTC).replace(tzinfo=None)) < timedelta(seconds=5)
    finally:
        monkeypatch.undo()
        time.tzset()


def test_today_is_the_servers_date_and_a_frozen_moments_date_when_frozen():
    assert clock.today() == NOW.date()
    clock.freeze(datetime(2026, 12, 31, 23, 59))
    assert clock.today() == date(2026, 12, 31)
    clock.freeze(None)
    assert clock.today() == date.today()


def test_a_frozen_moment_is_taken_as_utc():
    clock.freeze(datetime(2026, 1, 2, 3, 4, 5))
    assert clock.now() == datetime(2026, 1, 2, 3, 4, 5)


def test_a_time_to_store_is_converted_to_utc_and_trimmed():
    sydney = datetime.fromisoformat("2026-12-22T20:00:00.5+11:00")
    assert clock.as_stored(sydney) == MOMENT_ON_THE_22ND
    assert clock.as_stored(datetime(2026, 12, 22, 9, 0, 0, 7)) == MOMENT_ON_THE_22ND
