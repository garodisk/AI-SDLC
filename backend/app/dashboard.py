"""Every dashboard figure, worked out from the live data.

The window is the last 12 months, ending with the current month: from the
first day of the month 11 months ago.
"""

from datetime import date, datetime, timedelta
from typing import TypedDict

from sqlalchemy import BigInteger, Connection, cast, extract, func, select

from . import activities, clock, stages
from .db import deals

FOLLOW_UP_DAYS = 7


def month_start(day: date, months_back: int = 0) -> date:
    index = day.year * 12 + day.month - 1 - months_back
    return date(index // 12, index % 12 + 1, 1)


def _months(today: date) -> list[str]:
    return [month_start(today, back).strftime("%Y-%m") for back in range(11, -1, -1)]


class _MonthFigures(TypedDict):
    month: str
    revenue: int
    won_count: int
    lost_count: int


class _StageFigures(TypedDict):
    stage: str
    count: int
    value: int
    expected_revenue: float


class _FunnelStep(TypedDict):
    stage: str
    count: int
    value: int


def _monthly_figures(conn: Connection, today: date) -> list[_MonthFigures]:
    """Won and lost per month, by close date."""
    start = month_start(today, 11)
    next_month = month_start(today, -1)
    year, month = extract("year", deals.c.close_date), extract("month", deals.c.close_date)
    closed = conn.execute(
        select(year, month, deals.c.stage, func.count(), func.sum(deals.c.value))
        .where(
            deals.c.stage.in_(stages.CLOSED_STAGES),
            deals.c.close_date >= start,
            deals.c.close_date < next_month,
        )
        .group_by(year, month, deals.c.stage)
    ).all()
    months: dict[str, _MonthFigures] = {
        key: {"month": key, "revenue": 0, "won_count": 0, "lost_count": 0} for key in _months(today)
    }
    for closed_year, closed_month, stage, count, value in closed:
        key = f"{int(closed_year):04d}-{int(closed_month):02d}"
        if stage == "won":
            months[key]["revenue"] = int(value)
            months[key]["won_count"] = int(count)
        else:
            months[key]["lost_count"] = int(count)
    return list(months.values())


def _open_stage_figures(conn: Connection) -> list[_StageFigures]:
    """Postgres sums to `numeric`, which psycopg gives as a Decimal, so figures are made plain
    numbers here: a Decimal and a float can't be added together later."""
    rows = {
        stage: (int(count), int(value), float(weighted))
        for stage, count, value, weighted in conn.execute(
            select(
                deals.c.stage,
                func.count(),
                func.sum(deals.c.value),
                func.sum(cast(deals.c.value, BigInteger) * deals.c.probability),  # int4 overflows
            )
            .where(deals.c.stage.in_(stages.OPEN_STAGES))
            .group_by(deals.c.stage)
        )
    }
    by_stage: list[_StageFigures] = []
    for stage in stages.OPEN_STAGES:
        count, value, weighted = rows.get(stage, (0, 0, 0.0))
        by_stage.append(
            {"stage": stage, "count": count, "value": value, "expected_revenue": weighted / 100}
        )
    return by_stage


def _late_count(conn: Connection, today: date) -> int:
    return conn.execute(
        select(func.count()).where(
            deals.c.stage.in_(stages.OPEN_STAGES), deals.c.close_date < today
        )
    ).scalar_one()


def _funnel(conn: Connection, start: date) -> list[_FunnelStep]:
    """Deals created in the window that are at a stage or past it, Lost left out."""
    reached = {
        stage: (int(count), int(value))
        for stage, count, value in conn.execute(
            select(deals.c.stage, func.count(), func.sum(deals.c.value))
            .where(
                deals.c.stage != "lost",
                deals.c.created_at >= datetime.combine(start, datetime.min.time()),
            )
            .group_by(deals.c.stage)
        )
    }
    funnel_stages = stages.OPEN_STAGES + ("won",)
    funnel: list[_FunnelStep] = []
    for index, stage in enumerate(funnel_stages):
        at_or_past = funnel_stages[index:]
        funnel.append(
            {
                "stage": stage,
                "count": sum(reached.get(s, (0, 0))[0] for s in at_or_past),
                "value": sum(reached.get(s, (0, 0))[1] for s in at_or_past),
            }
        )
    return funnel


def _headline(months: list[_MonthFigures], by_stage: list[_StageFigures], late_count: int) -> dict:
    won_count = sum(m["won_count"] for m in months)
    lost_count = sum(m["lost_count"] for m in months)
    return {
        "revenue_this_month": months[-1]["revenue"],
        "revenue_last_month": months[-2]["revenue"],
        "open_count": sum(s["count"] for s in by_stage),
        "open_value": sum(s["value"] for s in by_stage),
        "late_count": late_count,
        "expected_revenue": sum(s["expected_revenue"] for s in by_stage),
        "won_count": won_count,
        "lost_count": lost_count,
        "win_rate": won_count / (won_count + lost_count) if won_count + lost_count else None,
    }


def figures(conn: Connection) -> dict:
    today = clock.today()
    months = _monthly_figures(conn, today)
    by_stage = _open_stage_figures(conn)
    return {
        "today": today,
        "headline": _headline(months, by_stage, _late_count(conn, today)),
        "months": months,
        "by_stage": by_stage,
        "funnel": _funnel(conn, month_start(today, 11)),
        "follow_ups": activities.follow_ups(conn, today + timedelta(days=FOLLOW_UP_DAYS)),
        "recent_activity": activities.recent(conn, 10),
    }
