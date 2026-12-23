"""Every dashboard figure, worked out from the live data.

The window is the last 12 months, ending with the current month: from the
first day of the month 11 months ago.
"""

from datetime import date, datetime, timedelta

from sqlalchemy import Connection, func, select

from . import activities, clock, stages
from .db import deals

FOLLOW_UP_DAYS = 7


def month_start(day: date, months_back: int = 0) -> date:
    index = day.year * 12 + day.month - 1 - months_back
    return date(index // 12, index % 12 + 1, 1)


def _months(today: date) -> list[str]:
    return [month_start(today, back).strftime("%Y-%m") for back in range(11, -1, -1)]


def figures(conn: Connection) -> dict:
    today = clock.today()
    start = month_start(today, 11)
    next_month = month_start(today, -1)

    # Won and lost per month, by close date.
    month = func.strftime("%Y-%m", deals.c.close_date)
    closed = conn.execute(
        select(month, deals.c.stage, func.count(), func.sum(deals.c.value))
        .where(
            deals.c.stage.in_(stages.CLOSED_STAGES),
            deals.c.close_date >= start,
            deals.c.close_date < next_month,
        )
        .group_by(month, deals.c.stage)
    ).all()
    months = {key: {"month": key, "revenue": 0, "won_count": 0, "lost_count": 0} for key in _months(today)}
    for key, stage, count, value in closed:
        if stage == "won":
            months[key]["revenue"] = value
            months[key]["won_count"] = count
        else:
            months[key]["lost_count"] = count
    month_list = list(months.values())

    # Open deals by stage.
    by_stage_rows = {
        stage: (count, value, weighted)
        for stage, count, value, weighted in conn.execute(
            select(
                deals.c.stage,
                func.count(),
                func.sum(deals.c.value),
                func.sum(deals.c.value * deals.c.probability),
            )
            .where(deals.c.stage.in_(stages.OPEN_STAGES))
            .group_by(deals.c.stage)
        )
    }
    by_stage = [
        {
            "stage": stage,
            "count": by_stage_rows.get(stage, (0, 0, 0))[0],
            "value": by_stage_rows.get(stage, (0, 0, 0))[1],
            "expected_revenue": by_stage_rows.get(stage, (0, 0, 0))[2] / 100,
        }
        for stage in stages.OPEN_STAGES
    ]
    late_count = conn.execute(
        select(func.count()).where(deals.c.stage.in_(stages.OPEN_STAGES), deals.c.close_date < today)
    ).scalar_one()

    # Funnel: deals created in the window that are at a stage or past it, Lost left out.
    reached = {
        stage: (count, value)
        for stage, count, value in conn.execute(
            select(deals.c.stage, func.count(), func.sum(deals.c.value))
            .where(deals.c.stage != "lost", deals.c.created_at >= datetime.combine(start, datetime.min.time()))
            .group_by(deals.c.stage)
        )
    }
    funnel_stages = stages.OPEN_STAGES + ("won",)
    funnel = []
    for index, stage in enumerate(funnel_stages):
        at_or_past = funnel_stages[index:]
        funnel.append(
            {
                "stage": stage,
                "count": sum(reached.get(s, (0, 0))[0] for s in at_or_past),
                "value": sum(reached.get(s, (0, 0))[1] for s in at_or_past),
            }
        )

    won_count = sum(m["won_count"] for m in month_list)
    lost_count = sum(m["lost_count"] for m in month_list)
    return {
        "today": today,
        "headline": {
            "revenue_this_month": month_list[-1]["revenue"],
            "revenue_last_month": month_list[-2]["revenue"],
            "open_count": sum(s["count"] for s in by_stage),
            "open_value": sum(s["value"] for s in by_stage),
            "late_count": late_count,
            "expected_revenue": sum(s["expected_revenue"] for s in by_stage),
            "won_count": won_count,
            "lost_count": lost_count,
            "win_rate": won_count / (won_count + lost_count) if won_count + lost_count else None,
        },
        "months": month_list,
        "by_stage": by_stage,
        "funnel": funnel,
        "follow_ups": activities.follow_ups(conn, today + timedelta(days=FOLLOW_UP_DAYS)),
        "recent_activity": activities.recent(conn, 10),
    }
