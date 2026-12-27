"""Dashboard figures on hand-built data with known answers. Today is 23 Dec 2026."""

from datetime import datetime
from decimal import Decimal
from typing import cast

import pytest
from sqlalchemy import Connection, update

from backend.app import dashboard
from backend.app.db import deals
from backend.app.schemas import Dashboard


@pytest.fixture
def data(client, make, engine):
    org = make.org()
    made = {
        "A": make.deal(org, "A", stage="won", value=10000, close_date="2026-12-05"),
        "B": make.deal(org, "B", stage="won", value=4000, close_date="2026-11-20"),
        "C": make.deal(org, "C", stage="won", value=6000, close_date="2026-01-15"),
        "D": make.deal(org, "D", stage="won", value=99000, close_date="2025-12-31"),
        "E": make.deal(org, "E", stage="lost", value=7000, close_date="2026-12-01"),
        "F": make.deal(org, "F", stage="lost", value=3000, close_date="2025-11-01"),
        "N": make.deal(org, "N", stage="new", value=20000, close_date="2027-02-01"),
        "Q": make.deal(org, "Q", stage="qualified", value=8000, close_date="2026-12-01"),
        "P": make.deal(
            org, "P", stage="proposal", value=12000, probability=60, close_date="2027-01-10"
        ),
    }
    with engine.begin() as conn:
        conn.execute(
            update(deals)
            .where(deals.c.id == made["D"]["id"])
            .values(created_at=datetime(2025, 10, 1, 9))
        )
    return made


def test_headline(client, data):
    headline = client.get("/api/dashboard").json()["headline"]
    assert headline == {
        "revenue_this_month": 10000,
        "revenue_last_month": 4000,
        "open_count": 3,
        "open_value": 40000,
        "late_count": 1,
        "expected_revenue": 11200,
        "won_count": 3,
        "lost_count": 1,
        "win_rate": 0.75,
    }


def test_twelve_months_including_empty_ones(client, data):
    months = client.get("/api/dashboard").json()["months"]
    assert [m["month"] for m in months] == [f"2026-{n:02d}" for n in range(1, 13)]
    by_month = {m["month"]: (m["revenue"], m["won_count"], m["lost_count"]) for m in months}
    assert by_month["2026-12"] == (10000, 1, 1)
    assert by_month["2026-11"] == (4000, 1, 0)
    assert by_month["2026-01"] == (6000, 1, 0)
    assert by_month["2026-06"] == (0, 0, 0)


def test_open_pipeline_by_stage(client, data):
    by_stage = client.get("/api/dashboard").json()["by_stage"]
    assert [(s["stage"], s["count"], s["value"], s["expected_revenue"]) for s in by_stage] == [
        ("new", 1, 20000, 2000),
        ("qualified", 1, 8000, 2000),
        ("proposal", 1, 12000, 7200),
        ("negotiation", 0, 0, 0),
    ]


def test_funnel_counts_deals_at_or_past_each_stage(client, data):
    funnel = client.get("/api/dashboard").json()["funnel"]
    assert [(s["stage"], s["count"], s["value"]) for s in funnel] == [
        ("new", 6, 60000),
        ("qualified", 5, 40000),
        ("proposal", 4, 32000),
        ("negotiation", 3, 20000),
        ("won", 3, 20000),
    ]
    values = [s["value"] for s in funnel]
    assert values == sorted(values, reverse=True)


def test_win_rate_with_nothing_closed(client, make):
    make.deal(make.org(), stage="new")
    assert client.get("/api/dashboard").json()["headline"]["win_rate"] is None


def test_follow_ups_at_their_edges(client, make):
    contact = make.contact()
    for description, day in [
        ("Long overdue", "2026-11-01"),
        ("Yesterday", "2026-12-22"),
        ("Today", "2026-12-23"),
        ("Day 7", "2026-12-30"),
        ("Day 8", "2026-12-31"),
    ]:
        make.activity(description, contact_id=contact["id"], follow_up_date=day)
    done = make.activity("Done already", contact_id=contact["id"], follow_up_date="2026-12-22")
    client.post(f"/api/activities/{done['id']}/done", json={"done": True})
    make.activity("No follow-up", contact_id=contact["id"])

    follow_ups = client.get("/api/dashboard").json()["follow_ups"]
    assert [(f["description"], f["is_overdue"]) for f in follow_ups] == [
        ("Long overdue", True),
        ("Yesterday", True),
        ("Today", False),
        ("Day 7", False),
    ]


def test_recent_activity_is_the_ten_newest(client, make):
    contact = make.contact()
    for day in range(1, 13):
        make.activity(
            f"Day {day}", contact_id=contact["id"], occurred_at=f"2026-12-{day:02d}T09:00:00"
        )
    make.activity("Planned call", contact_id=contact["id"], occurred_at="2026-12-28T09:00:00")
    deal = make.deal(make.org())
    client.post(f"/api/deals/{deal['id']}/move", json={"stage": "qualified", "index": 0})

    recent = client.get("/api/dashboard").json()["recent_activity"]
    assert len(recent) == 10
    assert recent[0]["description"] == "Moved from New to Qualified"
    assert recent[0]["deal_name"] == deal["name"]
    assert [a["description"] for a in recent[1:]] == [f"Day {d}" for d in range(12, 3, -1)]


def test_winning_a_deal_shows_on_the_dashboard(client, data):
    client.post(f"/api/deals/{data['N']['id']}/move", json={"stage": "won", "index": 0})
    headline = client.get("/api/dashboard").json()["headline"]
    assert headline["revenue_this_month"] == 30000
    assert headline["win_rate"] == 0.8


def test_follow_ups_and_recent_activity_name_who_added_each(client, make, as_person):
    contact = make.contact()
    activity = {"contact_id": contact["id"], "follow_up_date": "2026-12-24"}
    client.post(
        "/api/activities",
        json={"type": "call", "description": "Sam's call", **activity},
        headers=as_person("sam.ortiz@acme.com"),
    )
    make.activity("Test's note", type="note", contact_id=contact["id"])

    dashboard = client.get("/api/dashboard").json()
    assert [(a["description"], a["added_by"]) for a in dashboard["follow_ups"]] == [
        ("Sam's call", "Sam Ortiz")
    ]
    assert {(a["description"], a["added_by"]) for a in dashboard["recent_activity"]} == {
        ("Sam's call", "Sam Ortiz"),
        ("Test's note", "Test"),
    }


def test_stages_with_no_deals_sit_next_to_stages_with_some(client, make):
    org = make.org()
    make.deal(org, "N", stage="new", value=20000)
    make.deal(org, "P", stage="proposal", value=10000, probability=60)
    data = client.get("/api/dashboard").json()
    assert [(s["stage"], s["count"], s["expected_revenue"]) for s in data["by_stage"]] == [
        ("new", 1, 2000),
        ("qualified", 0, 0),
        ("proposal", 1, 6000),
        ("negotiation", 0, 0),
    ]
    assert data["headline"]["expected_revenue"] == 8000
    assert all(isinstance(s["expected_revenue"], float) for s in data["by_stage"])
    assert isinstance(data["headline"]["expected_revenue"], float)


class Answer(list):
    """A query's answer, as far as the dashboard reads it."""

    def all(self):
        return list(self)

    def scalar_one(self):
        return self[0]


class PostgresConnection:
    """Answers the dashboard's queries the way Postgres does and SQLite never does: `extract` and
    the sums of big numbers arrive as Decimals, and a stage with no deals has no row. The queries
    are told apart by how many columns they select; any other one finds nothing."""

    def __init__(self, closed_deals=(), open_deals=()):
        self.answers = {5: closed_deals, 4: open_deals, 1: [0]}

    def execute(self, statement):
        return Answer(self.answers.get(len(statement.selected_columns), []))


def figures_from_postgres(closed_deals=(), open_deals=()) -> dict:
    return dashboard.figures(cast(Connection, PostgresConnection(closed_deals, open_deals)))


def test_stage_figures_from_postgres_come_out_as_plain_numbers():
    """Postgres sums to `numeric`, which arrives as a Decimal, and a Decimal and a float can't be
    added together. The rows are made by hand, since SQLite never returns a Decimal."""
    figures = figures_from_postgres(
        open_deals=[("new", 2, 30000, Decimal(120000)), ("proposal", 1, 12000, Decimal(720000))]
    )

    by_stage = figures["by_stage"]
    assert [s["stage"] for s in by_stage] == ["new", "qualified", "proposal", "negotiation"]
    assert [s["expected_revenue"] for s in by_stage] == [1200.0, 0.0, 7200.0, 0.0]
    assert all(type(s["expected_revenue"]) is float for s in by_stage)
    assert all(type(s["count"]) is int and type(s["value"]) is int for s in by_stage)
    assert figures["headline"]["expected_revenue"] == 8400.0
    assert type(figures["headline"]["expected_revenue"]) is float
    assert Dashboard.model_validate(figures).model_dump_json()


def test_monthly_figures_from_postgres_come_out_as_plain_numbers():
    """`extract` and the sums can arrive as Decimals."""
    figures = figures_from_postgres(
        closed_deals=[
            (Decimal(2026), Decimal(12), "won", 2, Decimal(14000)),
            (Decimal(2026), Decimal(11), "lost", Decimal(1), Decimal(3000)),
        ]
    )

    months = figures["months"]
    assert months[-1] == {"month": "2026-12", "revenue": 14000, "won_count": 2, "lost_count": 0}
    assert months[-2] == {"month": "2026-11", "revenue": 0, "won_count": 0, "lost_count": 1}
    assert all(
        type(value) is int for month in months for key, value in month.items() if key != "month"
    )
    assert Dashboard.model_validate(figures).model_dump_json()
