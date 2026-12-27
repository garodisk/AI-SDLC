from collections import Counter
from contextlib import contextmanager
from datetime import datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, insert, select

from backend.app import clock, config, db, seed
from backend.app.db import activities, contacts, deals, make_engine, organizations, people
from backend.app.main import create_app

from .conftest import NOW, TODAY, sign_in


@contextmanager
def signed_in(path):
    """The app on this database, signed in as the test account."""
    with TestClient(create_app(path)) as client:
        yield sign_in(client)


@pytest.fixture
def seeded(tmp_path):
    """A new database: the app seeds it at startup."""
    with signed_in(tmp_path / "new.db") as client:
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


def reset_test_database(path):
    seed.main([], settings=config.in_test_mode(path), ask=no_asking)


def no_asking(question):
    raise AssertionError(f"A test database must not ask: {question}")


def test_reset_replaces_changed_data(tmp_path):
    path = tmp_path / "data.db"
    with signed_in(path) as client:
        before = everything(client)
        org_id = before["organizations"][0]["id"]
        client.delete(f"/api/organizations/{org_id}")
        client.post("/api/organizations", json={"name": "Added by hand"})
    reset_test_database(path)
    with signed_in(path) as client:
        after = everything(client)
    assert [o["name"] for o in after["organizations"]] == [
        o["name"] for o in before["organizations"]
    ]
    assert len(after["deals"]) == len(before["deals"])


def test_an_existing_database_is_not_reseeded(tmp_path):
    path = tmp_path / "data.db"
    with signed_in(path) as client:
        for org in client.get("/api/organizations").json():
            client.delete(f"/api/organizations/{org['id']}")
    with signed_in(path) as client:
        assert client.get("/api/organizations").json() == []


def test_the_reset_command_takes_its_database_from_the_settings(tmp_path, monkeypatch):
    path = tmp_path / "folder" / "fresh.db"
    monkeypatch.delenv("RENDER", raising=False)
    monkeypatch.setenv("ACCOUNTABLE_TEST_MODE", "1")
    monkeypatch.setenv("ACCOUNTABLE_DB", str(path))
    seed.main([])
    engine = make_engine(path)
    with engine.connect() as conn:
        assert conn.execute(select(organizations.c.id)).all()
        assert conn.execute(select(contacts.c.id)).all()
        assert conn.execute(select(deals.c.id)).all()
    engine.dispose()


def test_the_db_option_resets_that_sqlite_file_whatever_the_settings(tmp_path, monkeypatch):
    path = tmp_path / "chosen.db"
    for name in (
        "ACCOUNTABLE_TEST_MODE",
        "DATABASE_URL",
        "SUPABASE_URL",
        "SUPABASE_PUBLISHABLE_KEY",
    ):
        monkeypatch.delenv(name, raising=False)
    seed.main(["--db", str(path)], ask=no_asking)
    assert len(organization_names(config.in_test_mode(path))) >= 18


def test_the_reset_command_stops_with_a_message_when_a_setting_is_missing(monkeypatch):
    monkeypatch.delenv("ACCOUNTABLE_TEST_MODE", raising=False)
    for name in ("DATABASE_URL", "SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY"):
        monkeypatch.delenv(name, raising=False)
    with pytest.raises(SystemExit) as stopped:
        seed.main([], ask=no_asking)
    assert "DATABASE_URL is missing" in str(stopped.value)


# ---------- Reset leaves the people alone ----------


def test_reset_leaves_people_and_their_settings_alone(tmp_path):
    path = tmp_path / "data.db"
    with signed_in(path) as client:
        client.put("/api/settings", json={"theme": "dark"})
    reset_test_database(path)
    engine = make_engine(path)  # not through the app, which would add the person again
    with engine.connect() as conn:
        assert conn.execute(select(people.c.email)).scalars().all() == ["test@accountable.test"]
    engine.dispose()
    with signed_in(path) as client:
        assert client.get("/api/settings").json()["theme"] == "dark"


# ---------- Reset on Supabase asks first ----------


@pytest.fixture
def supabase_database(supabase_config):
    """A SQLite file standing in for the Supabase database, holding one record of its own."""
    db.migrate(supabase_config.database)
    engine = make_engine(supabase_config.database)
    with engine.begin() as conn:
        conn.execute(insert(organizations).values(name="Mine", created_at=NOW, updated_at=NOW))
    yield supabase_config
    engine.dispose()


def organization_names(app_config):
    engine = make_engine(app_config.database)
    try:
        with engine.connect() as conn:
            return conn.execute(select(organizations.c.name)).scalars().all()
    finally:
        engine.dispose()


def test_a_supabase_database_names_itself_and_resets_on_a_yes(supabase_database):
    questions = []

    def answer_yes(question):
        questions.append(question)
        return "yes"

    seed.main([], settings=supabase_database, ask=answer_yes)
    assert len(questions) == 1
    assert "abcdefghijklmnop.supabase.co" in questions[0]
    names = organization_names(supabase_database)
    assert "Mine" not in names and len(names) >= 18


@pytest.mark.parametrize("answer", ["", "no", "y", "Yes", "YES", "yes please", "yes!"])
def test_a_supabase_database_is_left_alone_unless_the_answer_is_exactly_yes(
    supabase_database, answer
):
    seed.main([], settings=supabase_database, ask=lambda _question: answer)
    assert organization_names(supabase_database) == ["Mine"]


def test_a_supabase_database_is_left_alone_when_nobody_can_answer(supabase_database):
    def nobody_there(_question):
        raise EOFError

    seed.main([], settings=supabase_database, ask=nobody_there)
    assert organization_names(supabase_database) == ["Mine"]


def test_the_question_never_shows_the_database_address(supabase_database):
    questions = []
    seed.main([], settings=supabase_database, ask=lambda q: questions.append(q) or "no")
    assert str(supabase_database.database) not in questions[0]


def test_a_sqlite_test_database_is_reset_without_asking(tmp_path):
    path = tmp_path / "test.db"
    reset_test_database(path)
    assert len(organization_names(config.in_test_mode(path))) >= 18


# ---------- Sample records have no author ----------


def test_sample_records_have_no_author(seeded):
    data = everything(seeded)
    records = [
        *data["organizations"],
        *data["contacts"],
        *data["deals"],
        *seeded.get("/api/activities").json(),
    ]
    assert records
    assert all(r["added_by"] is None and r["changed_by"] is None for r in records)
    with seeded.app.state.engine.connect() as conn:
        for table in (organizations, contacts, deals, activities):
            written_by = select(func.count()).where(
                table.c.created_by.is_not(None) | table.c.updated_by.is_not(None)
            )
            assert conn.execute(written_by).scalar_one() == 0, table.name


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
