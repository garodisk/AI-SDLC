from collections import Counter
from datetime import datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select

from backend.app import clock, seed
from backend.app.db import activities, contacts, deals, make_engine, organizations
from backend.app.main import create_app

from .conftest import TODAY


@pytest.fixture
def seeded(tmp_path):
    """A new database: the app seeds it at startup."""
    with TestClient(create_app(tmp_path / "new.db")) as client:
        yield client


def everything(client):
    return {
        "organizations": client.get("/api/organizations").json(),
        "contacts": client.get("/api/contacts").json(),
        "deals": client.get("/api/deals?filter=all").json(),
        "board": client.get("/api/pipeline").json(),
        "dashboard": client.get("/api/dashboard").json(),
    }


def test_sizes_are_in_the_spec_ranges(seeded):
    data = everything(seeded)
    assert 18 <= len(data["organizations"]) <= 22
    assert 55 <= len(data["contacts"]) <= 65
    assert 40 <= len(data["deals"]) <= 50
    with seeded.app.state.engine.connect() as conn:
        assert 100 <= len(conn.execute(select(activities.c.id)).all()) <= 140


def test_every_status_and_stage_is_present(seeded):
    data = everything(seeded)
    statuses = Counter(c["status"] for c in data["contacts"])
    assert set(statuses) == {"lead", "qualified", "customer"}
    assert statuses["customer"] >= 15
    stage_counts = Counter(d["stage"] for d in data["deals"])
    assert set(stage_counts) == {"new", "qualified", "proposal", "negotiation", "won", "lost"}
    assert 13 <= sum(stage_counts[s] for s in ("new", "qualified", "proposal", "negotiation")) <= 17


def test_every_month_has_a_win(seeded):
    months = everything(seeded)["dashboard"]["months"]
    assert all(m["won_count"] >= 1 and m["revenue"] > 0 for m in months)


def test_three_or_four_late_deals(seeded):
    assert 3 <= everything(seeded)["board"]["late_count"] <= 4


def test_follow_ups_in_each_group(seeded):
    follow_ups = everything(seeded)["dashboard"]["follow_ups"]
    dates = [f["follow_up_date"] for f in follow_ups]
    today = TODAY.isoformat()
    assert sum(d < today for d in dates) == 3
    assert sum(d == today for d in dates) == 2
    assert sum(today < d <= (TODAY + timedelta(days=7)).isoformat() for d in dates) >= 3
    with seeded.app.state.engine.connect() as conn:
        assert conn.execute(select(activities.c.id).where(activities.c.done.is_(True))).all()


def test_every_customer_has_a_won_deal(seeded):
    data = everything(seeded)
    won_contacts = {d["contact_id"] for d in data["deals"] if d["stage"] == "won"}
    customers = {c["id"] for c in data["contacts"] if c["status"] == "customer"}
    assert customers <= won_contacts


def test_stage_changes_match_each_deals_stage(seeded):
    for deal in everything(seeded)["deals"]:
        timeline = seeded.get(f"/api/deals/{deal['id']}").json()["timeline"]
        entries = [a["description"] for a in timeline if a["type"] == "stage_change"]
        if deal["stage"] == "new":
            assert entries == []
        else:
            label = deal["stage"].capitalize()
            assert entries[0].endswith(f"to {label}"), (deal["name"], entries)


def test_same_data_twice_on_the_same_day(tmp_path):
    dumps = []
    for name in ("one.db", "two.db"):
        app = create_app(tmp_path / name)
        with TestClient(app), app.state.engine.connect() as conn:
            dumps.append(
                {
                    t.name: conn.execute(select(t).order_by(t.c.id)).all()
                    for t in (organizations, contacts, deals, activities)
                }
            )
    assert dumps[0] == dumps[1]


def test_reset_replaces_changed_data(tmp_path):
    path = tmp_path / "data.db"
    with TestClient(create_app(path)) as client:
        before = everything(client)
        org_id = before["organizations"][0]["id"]
        client.delete(f"/api/organizations/{org_id}")
        client.post("/api/organizations", json={"name": "Added by hand"})
    seed.main(["--db", str(path)])
    with TestClient(create_app(path)) as client:
        after = everything(client)
    assert [o["name"] for o in after["organizations"]] == [
        o["name"] for o in before["organizations"]
    ]
    assert len(after["deals"]) == len(before["deals"])


def test_an_existing_database_is_not_reseeded(tmp_path):
    path = tmp_path / "data.db"
    with TestClient(create_app(path)) as client:
        for org in client.get("/api/organizations").json():
            client.delete(f"/api/organizations/{org['id']}")
    with TestClient(create_app(path)) as client:
        assert client.get("/api/organizations").json() == []


def test_reset_command_creates_a_missing_database(tmp_path):
    path = tmp_path / "folder" / "fresh.db"
    seed.main(["--db", str(path)])
    engine = make_engine(path)
    with engine.connect() as conn:
        assert conn.execute(select(organizations.c.id)).all()
        assert conn.execute(select(contacts.c.id)).all()
        assert conn.execute(select(deals.c.id)).all()
    engine.dispose()


def test_records_start_before_what_belongs_to_them(seeded):
    with seeded.app.state.engine.connect() as conn:
        org_start = dict(conn.execute(select(organizations.c.id, organizations.c.created_at)).all())
        contact_start = dict(conn.execute(select(contacts.c.id, contacts.c.created_at)).all())
        for deal in conn.execute(select(deals)).all():
            assert org_start[deal.organization_id] < deal.created_at, deal.name
            if deal.contact_id is not None:
                assert contact_start[deal.contact_id] < deal.created_at, deal.name


def test_seeding_just_after_midnight_keeps_today_today(tmp_path):
    """On the 1st at 00:10, this month's closed deals close today, and their last
    stage change is dated today, not pushed back into yesterday."""
    first_of_month = datetime(2026, 12, 1, 0, 10)
    clock.freeze(first_of_month)
    app = create_app(tmp_path / "midnight.db")
    with TestClient(app), app.state.engine.connect() as conn:
        closed = conn.execute(
            select(deals.c.id, deals.c.close_date).where(deals.c.stage.in_(("won", "lost")))
        ).all()
        last_entry = dict(
            conn.execute(
                select(activities.c.deal_id, func.max(activities.c.occurred_at))
                .where(activities.c.type == "stage_change")
                .group_by(activities.c.deal_id)
            ).all()
        )
    assert any(close == first_of_month.date() for _id, close in closed)
    for deal_id, close in closed:
        assert last_entry[deal_id].date() == close, deal_id
        assert last_entry[deal_id] <= first_of_month
