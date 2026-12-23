"""The sample data: a small company that sells software and services to other businesses.

Every date is worked out from today, so "due soon", "overdue" and "late" are true
on the day it runs. A fixed random seed makes it the same every time on the same day.

Reset the database to the sample data with:
    python -m backend.app.seed [--db PATH]
"""

import argparse
import random
from datetime import date, datetime, time, timedelta
from pathlib import Path

from sqlalchemy import Connection, delete, update

from . import clock, config, db, stages
from .dashboard import month_start
from .db import activities, contacts, deals, organizations

ORGANIZATIONS = [
    ("Northwind Labs", "northwindlabs.com", "Software", "Data team of 40. Renewal decisions sit with the CTO."),
    ("Brightline Logistics", "brightline-logistics.com", "Logistics", "Runs 14 warehouses across the Midwest."),
    ("Atlas Financial", "atlasfinancial.com", "Financial services", "Strict security review before any purchase."),
    ("Halden Health", "haldenhealth.org", "Healthcare", "Regional clinic group. Procurement runs on a quarterly cycle."),
    ("Juniper Media", "junipermedia.co", "Media", "Digital publisher, moves fast on small projects."),
    ("Oakmere Retail", "oakmere.com", "Retail", "45 stores. Peak season freeze from November to January."),
    ("Fernwood Education", "fernwood.edu", "Education", "Budget set each spring for the next school year."),
    ("Copperfield Manufacturing", "copperfieldmfg.com", "Manufacturing", "Two plants. Their IT team is small and stretched."),
    ("Ridgeway Manufacturing", "ridgeway-mfg.com", "Manufacturing", "Moving off an old ERP system this year."),
    ("Lumen Health", "lumenhealth.com", "Healthcare", "Fast-growing telehealth provider."),
    ("Harbour & Finch", "harbourfinch.com", "Professional services", "Law firm, 120 staff. Very responsive by email."),
    ("Kestrel Software", "kestrelsoftware.io", "Software", "Builds scheduling tools for clinics."),
    ("Bluestem Bank", "bluestembank.com", "Financial services", "Community bank. Board approval needed above $50k."),
    ("Cobalt Freight", "cobaltfreight.com", "Logistics", "Cross-border trucking, mostly US and Canada."),
    ("Wren Analytics", "wrenanalytics.com", "Professional services", "Consultancy that resells our reporting suite."),
    ("Pinecrest Schools", "pinecrestschools.org", "Education", "District of 12 schools."),
    ("Saltmarsh Outfitters", "saltmarsh.shop", "Retail", "Online-first outdoor retailer."),
    ("Meridian Insurance", "meridian-insure.com", "Financial services", "Interested in the analytics platform for claims."),
    ("Tallis Studios", "tallisstudios.com", "Media", "Video production, about 60 staff."),
    ("Granite Peak Consulting", "granitepeak.co", "Other", "Small team, often refers clients to us."),
]

# Contacts per organization, in the order above: 56 in all, plus 4 with no organization.
CONTACTS_PER_ORG = [3, 4, 2, 5, 3, 2, 4, 3, 2, 3, 4, 2, 3, 2, 3, 2, 3, 2, 2, 2]
UNATTACHED_CONTACTS = 4

FIRST_NAMES = [
    "Priya", "Tom", "Grace", "Omar", "Dan", "Sofia", "Marcus", "Hannah", "Leo", "Aisha",
    "Ellen", "Ravi", "Maya", "James", "Chloe", "Daniel", "Nina", "Samuel", "Lucy", "Owen",
    "Fatima", "Ben", "Clara", "Isaac", "Zoe", "Ethan", "Mei", "Adam", "Laura", "Victor",
]
LAST_NAMES = [
    "Nair", "Okafor", "Lindqvist", "Haddad", "Whitaker", "Alvarez", "Reid", "Becker", "Brandt", "Karim",
    "Marsh", "Menon", "Chen", "Doyle", "Park", "Novak", "Santos", "Fischer", "Hughes", "Kowalski",
    "Moreau", "Osei", "Rossi", "Tanaka", "Walsh", "Young", "Ibrahim", "Lund", "Patel", "Quinn",
]
JOB_TITLES = [
    "CTO", "VP Engineering", "Head of Operations", "Founder", "Procurement Manager", "IT Director",
    "Finance Director", "Head of Data", "Operations Manager", "CEO", "Product Lead", "COO",
]

DEAL_NAMES = [
    "Analytics platform rollout", "Data warehouse migration", "Support retainer {year}", "Customer portal pilot",
    "Security audit package", "Mobile app redesign", "Inventory API integration", "Cloud cost review",
    "ERP connector build", "Data platform licence", "Onboarding automation", "Training programme",
    "Warehouse tracking system", "Platform renewal {year}", "Managed support plan", "Reporting suite",
    "Security monitoring", "Payments integration", "Fleet dashboard", "Staff training", "CRM migration",
    "Kiosk software", "Website relaunch", "Claims analytics", "Scheduling module", "Single sign-on setup",
    "Backup and recovery plan", "Compliance reporting", "Partner portal", "Data quality review",
    "Forecasting tool", "Helpdesk integration", "Network upgrade", "Document management", "Billing system update",
    "Pricing engine", "Shipment tracking API", "Student records sync", "Video asset library", "Loyalty app",
    "Risk dashboard", "Telehealth integration", "Contract management", "Field service app", "Licence true-up",
]

CALLS = [
    "Talked through the rollout timeline with {first}",
    "Discovery call about their current tools",
    "Walked {first} through the pricing options",
    "Call about budget sign-off",
    "Checked in after the trial",
    "Intro call, interested in a support plan",
    "Reviewed the scope with {first} and their team",
]
EMAILS = [
    "Sent pricing for a 3-year term",
    "Shared a case study from a similar customer",
    "Sent the revised proposal",
    "Answered the security questionnaire",
    "Sent the order form for signature",
    "Shared the implementation plan",
    "Sent a summary of today's call",
]
NOTES = [
    "Budget approved by their CFO, waiting on legal",
    "Asked for references in their industry",
    "They want to start next quarter",
    "Procurement needs two quotes",
    "Decision expected after their board meeting",
    "{first} prefers email to calls",
    "Competitor is cheaper, but slower to set up",
]

# Won and lost deals per month, oldest first, ending with the current month.
WON_PER_MONTH = [1, 2, 1, 2, 1, 2, 1, 2, 2, 1, 3, 2]
LOST_PER_MONTH = [1, 0, 1, 1, 0, 1, 1, 0, 1, 2, 1, 1]
# Open deals: (stage, days until the close date; negative means late).
OPEN_DEALS = [
    ("new", 65), ("new", 38), ("new", 73), ("new", 51),
    ("qualified", 37), ("qualified", 59), ("qualified", -5), ("qualified", 23),
    ("proposal", 30), ("proposal", 16), ("proposal", -11), ("proposal", 24),
    ("negotiation", -4), ("negotiation", 8), ("negotiation", 13),
]
# Follow-up dates, in days from today, for the open-deal and contact activities that have one.
FOLLOW_UPS = [-4, -3, -1, 0, 0, 1, 2, 4, 5, 6]
DONE_FOLLOW_UPS = [-9, -6, -2]


def reset(conn: Connection) -> None:
    """Empty every table and fill them with the sample data."""
    for table in (activities, deals, contacts, organizations):
        conn.execute(delete(table))
    fill(conn)


def fill(conn: Connection) -> None:
    rng = random.Random(2026)
    now = clock.now()
    today = now.date()

    def at(day: date, hour: int | None = None) -> datetime:
        """A time during the working day on `day`: never later than now, and never the day before."""
        moment = datetime.combine(day, time(hour if hour is not None else rng.randint(9, 16), rng.choice((0, 15, 30, 45))))
        return max(datetime.combine(day, time()), min(moment, now - timedelta(minutes=rng.randint(5, 50))))

    def insert(table, **values) -> int:
        return conn.execute(table.insert().values(**values)).inserted_primary_key[0]

    # Organizations.
    org_ids = []
    for name, domain, industry, notes in ORGANIZATIONS:
        # Before every contact and deal: the oldest deals start about 480 days ago.
        created = at(today - timedelta(days=rng.randint(560, 640)))
        org_ids.append(
            insert(
                organizations, name=name, website=f"https://{domain}", industry=industry,
                notes=notes, created_at=created, updated_at=created,
            )
        )

    # Contacts. Statuses are set below, from their deals.
    names = [(first, last) for first in FIRST_NAMES for last in LAST_NAMES]
    rng.shuffle(names)
    names = names[: sum(CONTACTS_PER_ORG) + UNATTACHED_CONTACTS]
    org_contacts: dict[int, list[int]] = {org_id: [] for org_id in org_ids}
    contact_first: dict[int, str] = {}
    slots = [(org_id, ORGANIZATIONS[i][1]) for i, org_id in enumerate(org_ids) for _ in range(CONTACTS_PER_ORG[i])]
    slots += [(None, "mailbox.org")] * UNATTACHED_CONTACTS
    for (first, last), (org_id, domain) in zip(names, slots):
        created = at(today - timedelta(days=rng.randint(490, 550)))
        contact_id = insert(
            contacts, name=f"{first} {last}", email=f"{first}.{last}@{domain}".lower(),
            phone=f"+1 {rng.randint(201, 989)} 555 {rng.randint(100, 199):04d}",
            job_title=rng.choice(JOB_TITLES), organization_id=org_id, status="lead",
            created_at=created, updated_at=created,
        )
        contact_first[contact_id] = first
        if org_id is not None:
            org_contacts[org_id].append(contact_id)

    deal_names = [name.format(year=today.year + 1) for name in DEAL_NAMES]
    rng.shuffle(deal_names)
    columns: dict[str, list[tuple[date, int]]] = {stage: [] for stage in stages.STAGES}
    logged_on_deals: list[tuple[int, int, datetime]] = []  # (deal id, contact id, created) of open deals

    def add_deal(stage: str, org_id: int, contact_id: int, close: date, created: datetime) -> int:
        deal_id = insert(
            deals, name=deal_names.pop(), organization_id=org_id, contact_id=contact_id, stage=stage,
            value=round(rng.triangular(5000, 150000, 24000) / 500) * 500, probability=stages.USUAL_PROBABILITY[stage],
            close_date=close, position=0, created_at=created, updated_at=created,
        )
        columns[stage].append((close, deal_id))
        return deal_id

    def stage_entries(deal_id: int, path: list[str], start: datetime, end: datetime) -> None:
        """An entry for each step along `path`, spread between `start` and `end`."""
        steps = len(path) - 1
        for i in range(steps):
            moment = start + (end - start) * (i + 1) / (steps + 0.5)
            if i == steps - 1 and path[-1] in stages.CLOSED_STAGES:
                moment = end
            moment = moment.replace(second=0, microsecond=0)
            insert(
                activities, type="stage_change", deal_id=deal_id,
                description=f"Moved from {stages.LABELS[path[i]]} to {stages.LABELS[path[i + 1]]}",
                occurred_at=moment, done=False, created_at=moment, updated_at=moment,
            )

    def log(kind: str, first: str, moment: datetime, *, deal_id=None, contact_id=None, follow_up=None, done=False) -> int:
        templates = {"call": CALLS, "email": EMAILS, "note": NOTES}[kind]
        return insert(
            activities, type=kind, deal_id=deal_id, contact_id=contact_id,
            description=rng.choice(templates).format(first=first), occurred_at=moment,
            follow_up_date=follow_up, done=done, created_at=moment, updated_at=moment,
        )

    def close_day(months_back: int) -> date:
        first = month_start(today, months_back)
        last_day = today.day if months_back == 0 else 28
        return first + timedelta(days=rng.randint(0, last_day - 1))

    # Won deals: one per organization, each with a different contact, who becomes a customer.
    customers: set[int] = set()
    won_orgs = org_ids[:]
    rng.shuffle(won_orgs)
    won_months = [11 - i for i, count in enumerate(WON_PER_MONTH) for _ in range(count)]
    for org_id, months_back in zip(won_orgs, won_months):
        contact_id = org_contacts[org_id][0]
        customers.add(contact_id)
        close = close_day(months_back)
        created = at(close - timedelta(days=rng.randint(30, 110)))
        deal_id = add_deal("won", org_id, contact_id, close, created)
        path = ["proposal", "negotiation", "won"] if rng.random() < 0.5 else ["negotiation", "won"]
        stage_entries(deal_id, path, created, at(close, 15))
        log(rng.choice(("call", "email", "note")), contact_first[contact_id], at(close - timedelta(days=rng.randint(2, 12))), deal_id=deal_id)

    # Lost deals.
    lost_months = [11 - i for i, count in enumerate(LOST_PER_MONTH) for _ in range(count)]
    for months_back in lost_months:
        org_id = rng.choice(org_ids)
        contact_id = rng.choice(org_contacts[org_id])
        close = close_day(months_back)
        created = at(close - timedelta(days=rng.randint(25, 90)))
        deal_id = add_deal("lost", org_id, contact_id, close, created)
        stage_entries(deal_id, [rng.choice(("qualified", "proposal", "negotiation")), "lost"], created, at(close, 14))

    # Open deals, with their contacts qualified unless they're already customers.
    qualified: set[int] = set()
    for stage, days in OPEN_DEALS:
        org_id = rng.choice(org_ids)
        contact_id = rng.choice(org_contacts[org_id])
        if contact_id not in customers:
            qualified.add(contact_id)
        created = at(today - timedelta(days=rng.randint(45, 90) if days < 0 else rng.randint(12, 60)))
        deal_id = add_deal(stage, org_id, contact_id, today + timedelta(days=days), created)
        path = list(stages.OPEN_STAGES[: stages.OPEN_STAGES.index(stage) + 1])
        stage_entries(deal_id, path, created, now - timedelta(days=2))
        logged_on_deals.append((deal_id, contact_id, created))

    # Notes, calls and emails on open deals: two each, the newest a few hours ago.
    follow_up_targets: list[int] = []
    yesterday = today - timedelta(days=1)
    newest_times = [
        now - timedelta(minutes=45),
        now - timedelta(minutes=130),
        datetime.combine(yesterday, time(16, 10)),
        datetime.combine(yesterday, time(11, 30)),
    ]
    for index, (deal_id, contact_id, created) in enumerate(logged_on_deals):
        span = max((now - created).days - 1, 1)
        if index < len(newest_times):
            newest = newest_times[index]
        else:
            newest = at(today - timedelta(days=rng.randint(1, min(span, 20))))
        follow_up_targets.append(log(rng.choice(("call", "email")), contact_first[contact_id], newest, deal_id=deal_id))
        log(rng.choice(("note", "call", "email")), contact_first[contact_id], at(today - timedelta(days=rng.randint(1, span))), deal_id=deal_id)

    # Activities on contacts themselves.
    all_contacts = sorted(contact_first)
    for index in range(12):
        contact_id = rng.choice(all_contacts)
        moment = at(today - timedelta(days=rng.randint(1, 60)))
        activity_id = log(rng.choice(("call", "email", "note")), contact_first[contact_id], moment, contact_id=contact_id)
        if index < 5:
            follow_up_targets.append(activity_id)

    # Follow-ups: some overdue, some today, some in the next 7 days, and a few already done.
    rng.shuffle(follow_up_targets)
    for index, (activity_id, days) in enumerate(zip(follow_up_targets, FOLLOW_UPS + DONE_FOLLOW_UPS)):
        conn.execute(
            update(activities)
            .where(activities.c.id == activity_id)
            .values(follow_up_date=today + timedelta(days=days), done=index >= len(FOLLOW_UPS))
        )

    # Statuses: customers have a won deal; contacts on open deals are qualified; the rest are leads.
    conn.execute(update(contacts).where(contacts.c.id.in_(customers)).values(status="customer"))
    conn.execute(update(contacts).where(contacts.c.id.in_(qualified)).values(status="qualified"))

    # Card order: open columns as added, Won and Lost most recent first.
    for stage, cards in columns.items():
        if stage in stages.CLOSED_STAGES:
            cards.sort(key=lambda card: card[0], reverse=True)
        for position, (_close, deal_id) in enumerate(cards):
            conn.execute(update(deals).where(deals.c.id == deal_id).values(position=position))


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(description="Reset the Accountable database to the sample data.")
    parser.add_argument("--db", type=Path, help="the database file (default: data/accountable.db)")
    args = parser.parse_args(argv)
    path = (args.db or config.db_path()).resolve()
    db.migrate(path)
    engine = db.make_engine(path)
    with engine.begin() as conn:
        reset(conn)
    engine.dispose()
    print(f"Reset {path} to the sample data.")


if __name__ == "__main__":
    main()
