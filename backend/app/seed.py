"""The sample data: a small company that sells software and services to other businesses.

Every date is worked out from today, so "due soon", "overdue" and "late" are true
on the day it runs. A fixed random seed makes it the same every time on the same day.

Reset the database named by the settings to the sample data with:
    python -m backend.app.seed
A Supabase database asks first. In test mode (ACCOUNTABLE_TEST_MODE=1) the SQLite file named by
ACCOUNTABLE_DB is reset without asking, and so is the file named by `--db PATH` whatever the
settings are.
"""

import argparse
import random
from collections.abc import Callable
from datetime import date, datetime, time, timedelta
from pathlib import Path
from typing import NamedTuple

from sqlalchemy import Connection, Table, delete, update

from . import clock, config, db, stages
from .dashboard import month_start
from .db import activities, contacts, deals, organizations

ORGANIZATIONS = [
    (
        "Northwind Labs",
        "northwindlabs.com",
        "Software",
        "Data team of 40. Renewal decisions sit with the CTO.",
    ),
    (
        "Brightline Logistics",
        "brightline-logistics.com",
        "Logistics",
        "Runs 14 warehouses across the Midwest.",
    ),
    (
        "Atlas Financial",
        "atlasfinancial.com",
        "Financial services",
        "Strict security review before any purchase.",
    ),
    (
        "Halden Health",
        "haldenhealth.org",
        "Healthcare",
        "Regional clinic group. Procurement runs on a quarterly cycle.",
    ),
    (
        "Juniper Media",
        "junipermedia.co",
        "Media",
        "Digital publisher, moves fast on small projects.",
    ),
    (
        "Oakmere Retail",
        "oakmere.com",
        "Retail",
        "45 stores. Peak season freeze from November to January.",
    ),
    (
        "Fernwood Education",
        "fernwood.edu",
        "Education",
        "Budget set each spring for the next school year.",
    ),
    (
        "Copperfield Manufacturing",
        "copperfieldmfg.com",
        "Manufacturing",
        "Two plants. Their IT team is small and stretched.",
    ),
    (
        "Ridgeway Manufacturing",
        "ridgeway-mfg.com",
        "Manufacturing",
        "Moving off an old ERP system this year.",
    ),
    ("Lumen Health", "lumenhealth.com", "Healthcare", "Fast-growing telehealth provider."),
    (
        "Harbour & Finch",
        "harbourfinch.com",
        "Professional services",
        "Law firm, 120 staff. Very responsive by email.",
    ),
    ("Kestrel Software", "kestrelsoftware.io", "Software", "Builds scheduling tools for clinics."),
    (
        "Bluestem Bank",
        "bluestembank.com",
        "Financial services",
        "Community bank. Board approval needed above $50k.",
    ),
    (
        "Cobalt Freight",
        "cobaltfreight.com",
        "Logistics",
        "Cross-border trucking, mostly US and Canada.",
    ),
    (
        "Wren Analytics",
        "wrenanalytics.com",
        "Professional services",
        "Consultancy that resells our reporting suite.",
    ),
    ("Pinecrest Schools", "pinecrestschools.org", "Education", "District of 12 schools."),
    ("Saltmarsh Outfitters", "saltmarsh.shop", "Retail", "Online-first outdoor retailer."),
    (
        "Meridian Insurance",
        "meridian-insure.com",
        "Financial services",
        "Interested in the analytics platform for claims.",
    ),
    ("Tallis Studios", "tallisstudios.com", "Media", "Video production, about 60 staff."),
    (
        "Granite Peak Consulting",
        "granitepeak.co",
        "Other",
        "Small team, often refers clients to us.",
    ),
]

# Contacts per organization, in the order above: 56 in all, plus 4 with no organization.
CONTACTS_PER_ORG = [3, 4, 2, 5, 3, 2, 4, 3, 2, 3, 4, 2, 3, 2, 3, 2, 3, 2, 2, 2]
UNATTACHED_CONTACTS = 4

FIRST_NAMES = [
    "Priya",
    "Tom",
    "Grace",
    "Omar",
    "Dan",
    "Sofia",
    "Marcus",
    "Hannah",
    "Leo",
    "Aisha",
    "Ellen",
    "Ravi",
    "Maya",
    "James",
    "Chloe",
    "Daniel",
    "Nina",
    "Samuel",
    "Lucy",
    "Owen",
    "Fatima",
    "Ben",
    "Clara",
    "Isaac",
    "Zoe",
    "Ethan",
    "Mei",
    "Adam",
    "Laura",
    "Victor",
]
LAST_NAMES = [
    "Nair",
    "Okafor",
    "Lindqvist",
    "Haddad",
    "Whitaker",
    "Alvarez",
    "Reid",
    "Becker",
    "Brandt",
    "Karim",
    "Marsh",
    "Menon",
    "Chen",
    "Doyle",
    "Park",
    "Novak",
    "Santos",
    "Fischer",
    "Hughes",
    "Kowalski",
    "Moreau",
    "Osei",
    "Rossi",
    "Tanaka",
    "Walsh",
    "Young",
    "Ibrahim",
    "Lund",
    "Patel",
    "Quinn",
]
JOB_TITLES = [
    "CTO",
    "VP Engineering",
    "Head of Operations",
    "Founder",
    "Procurement Manager",
    "IT Director",
    "Finance Director",
    "Head of Data",
    "Operations Manager",
    "CEO",
    "Product Lead",
    "COO",
]

DEAL_NAMES = [
    "Analytics platform rollout",
    "Data warehouse migration",
    "Support retainer {year}",
    "Customer portal pilot",
    "Security audit package",
    "Mobile app redesign",
    "Inventory API integration",
    "Cloud cost review",
    "ERP connector build",
    "Data platform licence",
    "Onboarding automation",
    "Training programme",
    "Warehouse tracking system",
    "Platform renewal {year}",
    "Managed support plan",
    "Reporting suite",
    "Security monitoring",
    "Payments integration",
    "Fleet dashboard",
    "Staff training",
    "CRM migration",
    "Kiosk software",
    "Website relaunch",
    "Claims analytics",
    "Scheduling module",
    "Single sign-on setup",
    "Backup and recovery plan",
    "Compliance reporting",
    "Partner portal",
    "Data quality review",
    "Forecasting tool",
    "Helpdesk integration",
    "Network upgrade",
    "Document management",
    "Billing system update",
    "Pricing engine",
    "Shipment tracking API",
    "Student records sync",
    "Video asset library",
    "Loyalty app",
    "Risk dashboard",
    "Telehealth integration",
    "Contract management",
    "Field service app",
    "Licence true-up",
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
    ("new", 65),
    ("new", 38),
    ("new", 73),
    ("new", 51),
    ("qualified", 37),
    ("qualified", 59),
    ("qualified", -5),
    ("qualified", 23),
    ("proposal", 30),
    ("proposal", 16),
    ("proposal", -11),
    ("proposal", 24),
    ("negotiation", -4),
    ("negotiation", 8),
    ("negotiation", 13),
]
# Follow-up dates, in days from today, for the open-deal and contact activities that have one.
FOLLOW_UPS = [-4, -3, -1, 0, 0, 1, 2, 4, 5, 6]
DONE_FOLLOW_UPS = [-9, -6, -2]
# Activities on contacts themselves, and how many of them have a follow-up.
CONTACT_ACTIVITIES = 12
CONTACT_ACTIVITIES_WITH_FOLLOW_UP = 5


def reset(conn: Connection) -> None:
    """Empty every table and fill them with the sample data."""
    for table in (activities, deals, contacts, organizations):
        conn.execute(delete(table))
    fill(conn)


def fill(conn: Connection) -> None:
    _SampleDataBuilder(conn).build()


class _OpenDeal(NamedTuple):
    deal_id: int
    contact_id: int
    created: datetime


class _SampleDataBuilder:
    """Makes the sample data. Every step draws from the one seeded random generator,
    so the order of the steps in `build` is part of what makes the data the same each time."""

    def __init__(self, conn: Connection) -> None:
        self.conn = conn
        self.rng = random.Random(2026)
        self.now = clock.now()  # UTC, like every stored time
        self.today = clock.today()  # the server's calendar date, which dates are relative to
        self.org_ids: list[int] = []
        self.org_contacts: dict[int, list[int]] = {}
        self.contact_first: dict[int, str] = {}
        self.deal_names: list[str] = []
        self.columns: dict[str, list[tuple[date, int]]] = {stage: [] for stage in stages.STAGES}
        self.customers: set[int] = set()
        self.qualified: set[int] = set()
        self.open_deals: list[_OpenDeal] = []
        self.follow_up_targets: list[int] = []

    def build(self) -> None:
        self._add_organizations()
        self._add_contacts()
        self._shuffle_deal_names()
        self._add_won_deals()
        self._add_lost_deals()
        self._add_open_deals()
        self._log_on_open_deals()
        self._log_on_contacts()
        self._schedule_follow_ups()
        self._set_contact_statuses()
        self._order_cards()

    def _insert(self, table: Table, **values: object) -> int:
        return db.inserted_id(self.conn.execute(table.insert().values(**values)))

    def _at(self, day: date, hour: int | None = None) -> datetime:
        """A time during the working day on `day`, never later than now. It stays on `day`
        unless that would put it in the future, as when the server's date is ahead of UTC's."""
        hour = hour if hour is not None else self.rng.randint(9, 16)
        minute = self.rng.choice((0, 15, 30, 45))
        moment = datetime.combine(day, time(hour, minute))
        latest = self.now - timedelta(minutes=self.rng.randint(5, 50))
        return min(max(datetime.combine(day, time()), min(moment, latest)), self.now)

    def _at_days_before(self, day: date, fewest: int, most: int) -> datetime:
        return self._at(day - timedelta(days=self.rng.randint(fewest, most)))

    def _close_day(self, months_back: int) -> date:
        first = month_start(self.today, months_back)
        last_day = self.today.day if months_back == 0 else 28
        return first + timedelta(days=self.rng.randint(0, last_day - 1))

    def _add_organizations(self) -> None:
        for name, domain, industry, notes in ORGANIZATIONS:
            # Before every contact and deal: the oldest deals start about 480 days ago.
            created = self._at_days_before(self.today, 560, 640)
            org_id = self._insert(
                organizations,
                name=name,
                website=f"https://{domain}",
                industry=industry,
                notes=notes,
                created_at=created,
                updated_at=created,
            )
            self.org_ids.append(org_id)

    def _contact_slots(self) -> list[tuple[int | None, str]]:
        """The organization and email domain of each contact, in order."""
        slots: list[tuple[int | None, str]] = [
            (org_id, ORGANIZATIONS[index][1])
            for index, org_id in enumerate(self.org_ids)
            for _ in range(CONTACTS_PER_ORG[index])
        ]
        slots += [(None, "mailbox.org")] * UNATTACHED_CONTACTS
        return slots

    def _add_contacts(self) -> None:
        """Statuses are set later, from their deals."""
        names = [(first, last) for first in FIRST_NAMES for last in LAST_NAMES]
        self.rng.shuffle(names)
        names = names[: sum(CONTACTS_PER_ORG) + UNATTACHED_CONTACTS]
        self.org_contacts = {org_id: [] for org_id in self.org_ids}
        for (first, last), (org_id, domain) in zip(names, self._contact_slots()):
            contact_id = self._add_contact(first, last, org_id, domain)
            self.contact_first[contact_id] = first
            if org_id is not None:
                self.org_contacts[org_id].append(contact_id)

    def _add_contact(self, first: str, last: str, org_id: int | None, domain: str) -> int:
        created = self._at_days_before(self.today, 490, 550)
        return self._insert(
            contacts,
            name=f"{first} {last}",
            email=f"{first}.{last}@{domain}".lower(),
            phone=self._phone(),
            job_title=self.rng.choice(JOB_TITLES),
            organization_id=org_id,
            status="lead",
            created_at=created,
            updated_at=created,
        )

    def _phone(self) -> str:
        return f"+1 {self.rng.randint(201, 989)} 555 {self.rng.randint(100, 199):04d}"

    def _shuffle_deal_names(self) -> None:
        self.deal_names = [name.format(year=self.today.year + 1) for name in DEAL_NAMES]
        self.rng.shuffle(self.deal_names)

    def _add_deal(
        self, stage: str, org_id: int, contact_id: int, close: date, created: datetime
    ) -> int:
        deal_id = self._insert(
            deals,
            name=self.deal_names.pop(),
            organization_id=org_id,
            contact_id=contact_id,
            stage=stage,
            value=round(self.rng.triangular(5000, 150000, 24000) / 500) * 500,
            probability=stages.USUAL_PROBABILITY[stage],
            close_date=close,
            position=0,
            created_at=created,
            updated_at=created,
        )
        self.columns[stage].append((close, deal_id))
        return deal_id

    def _add_stage_entries(
        self, deal_id: int, path: list[str], start: datetime, end: datetime
    ) -> None:
        """An entry for each step along `path`, spread between `start` and `end`."""
        steps = len(path) - 1
        for i in range(steps):
            is_closing_step = i == steps - 1 and path[-1] in stages.CLOSED_STAGES
            moment = end if is_closing_step else start + (end - start) * (i + 1) / (steps + 0.5)
            moment = moment.replace(second=0, microsecond=0)
            self._insert(
                activities,
                type="stage_change",
                deal_id=deal_id,
                description=f"Moved from {stages.LABELS[path[i]]} to {stages.LABELS[path[i + 1]]}",
                occurred_at=moment,
                done=False,
                created_at=moment,
                updated_at=moment,
            )

    def _log(
        self,
        kind: str,
        first: str,
        moment: datetime,
        *,
        deal_id: int | None = None,
        contact_id: int | None = None,
    ) -> int:
        templates = {"call": CALLS, "email": EMAILS, "note": NOTES}[kind]
        return self._insert(
            activities,
            type=kind,
            deal_id=deal_id,
            contact_id=contact_id,
            description=self.rng.choice(templates).format(first=first),
            occurred_at=moment,
            done=False,
            created_at=moment,
            updated_at=moment,
        )

    def _add_won_deals(self) -> None:
        """One per organization, each with a different contact, who becomes a customer."""
        won_orgs = self.org_ids[:]
        self.rng.shuffle(won_orgs)
        for org_id, months_back in zip(won_orgs, _months_back(WON_PER_MONTH)):
            self._add_won_deal(org_id, months_back)

    def _add_won_deal(self, org_id: int, months_back: int) -> None:
        contact_id = self.org_contacts[org_id][0]
        self.customers.add(contact_id)
        close = self._close_day(months_back)
        created = self._at_days_before(close, 30, 110)
        deal_id = self._add_deal("won", org_id, contact_id, close, created)
        long_path = self.rng.random() < 0.5
        path = ["proposal", "negotiation", "won"] if long_path else ["negotiation", "won"]
        self._add_stage_entries(deal_id, path, created, self._at(close, 15))
        kind = self.rng.choice(("call", "email", "note"))
        moment = self._at_days_before(close, 2, 12)
        self._log(kind, self.contact_first[contact_id], moment, deal_id=deal_id)

    def _add_lost_deals(self) -> None:
        for months_back in _months_back(LOST_PER_MONTH):
            org_id = self.rng.choice(self.org_ids)
            contact_id = self.rng.choice(self.org_contacts[org_id])
            close = self._close_day(months_back)
            created = self._at_days_before(close, 25, 90)
            deal_id = self._add_deal("lost", org_id, contact_id, close, created)
            lost_from = self.rng.choice(("qualified", "proposal", "negotiation"))
            self._add_stage_entries(deal_id, [lost_from, "lost"], created, self._at(close, 14))

    def _add_open_deals(self) -> None:
        """Their contacts are qualified, unless they're already customers."""
        for stage, days in OPEN_DEALS:
            org_id = self.rng.choice(self.org_ids)
            contact_id = self.rng.choice(self.org_contacts[org_id])
            if contact_id not in self.customers:
                self.qualified.add(contact_id)
            fewest, most = (45, 90) if days < 0 else (12, 60)  # late deals are older
            created = self._at_days_before(self.today, fewest, most)
            close = self.today + timedelta(days=days)
            deal_id = self._add_deal(stage, org_id, contact_id, close, created)
            path = list(stages.OPEN_STAGES[: stages.OPEN_STAGES.index(stage) + 1])
            self._add_stage_entries(deal_id, path, created, self.now - timedelta(days=2))
            self.open_deals.append(_OpenDeal(deal_id, contact_id, created))

    def _newest_activity_times(self) -> list[datetime]:
        """For the first few open deals: an activity from a few hours ago, or yesterday."""
        yesterday = self.today - timedelta(days=1)
        yesterday_times = [
            datetime.combine(yesterday, time(16, 10)),
            datetime.combine(yesterday, time(11, 30)),
        ]
        return [
            self.now - timedelta(minutes=45),
            self.now - timedelta(minutes=130),
            *(min(moment, self.now) for moment in yesterday_times),  # UTC may be behind the date
        ]

    def _log_on_open_deals(self) -> None:
        """Notes, calls and emails on open deals: two each, the newest a few hours ago."""
        newest_times = self._newest_activity_times()
        for index, deal in enumerate(self.open_deals):
            first = self.contact_first[deal.contact_id]
            span = max((self.now - deal.created).days - 1, 1)
            if index < len(newest_times):
                newest = newest_times[index]
            else:
                newest = self._at_days_before(self.today, 1, min(span, 20))
            kind = self.rng.choice(("call", "email"))
            self.follow_up_targets.append(self._log(kind, first, newest, deal_id=deal.deal_id))
            kind = self.rng.choice(("note", "call", "email"))
            older = self._at_days_before(self.today, 1, span)
            self._log(kind, first, older, deal_id=deal.deal_id)

    def _log_on_contacts(self) -> None:
        all_contacts = sorted(self.contact_first)
        for index in range(CONTACT_ACTIVITIES):
            contact_id = self.rng.choice(all_contacts)
            moment = self._at_days_before(self.today, 1, 60)
            kind = self.rng.choice(("call", "email", "note"))
            first = self.contact_first[contact_id]
            activity_id = self._log(kind, first, moment, contact_id=contact_id)
            if index < CONTACT_ACTIVITIES_WITH_FOLLOW_UP:
                self.follow_up_targets.append(activity_id)

    def _schedule_follow_ups(self) -> None:
        """Some overdue, some today, some in the next 7 days, and a few already done."""
        self.rng.shuffle(self.follow_up_targets)
        days_from_today = FOLLOW_UPS + DONE_FOLLOW_UPS
        for index, (activity_id, days) in enumerate(zip(self.follow_up_targets, days_from_today)):
            self.conn.execute(
                update(activities)
                .where(activities.c.id == activity_id)
                .values(
                    follow_up_date=self.today + timedelta(days=days), done=index >= len(FOLLOW_UPS)
                )
            )

    def _set_contact_statuses(self) -> None:
        """Customers have a won deal; contacts on open deals are qualified; the rest are leads."""
        self._set_status(self.customers, "customer")
        self._set_status(self.qualified, "qualified")

    def _set_status(self, contact_ids: set[int], status: str) -> None:
        self.conn.execute(
            update(contacts).where(contacts.c.id.in_(contact_ids)).values(status=status)
        )

    def _order_cards(self) -> None:
        """Open columns as added, Won and Lost most recent first."""
        for stage, cards in self.columns.items():
            if stage in stages.CLOSED_STAGES:
                cards.sort(key=lambda card: card[0], reverse=True)
            for position, (_close, deal_id) in enumerate(cards):
                self.conn.execute(
                    update(deals).where(deals.c.id == deal_id).values(position=position)
                )


def _months_back(per_month: list[int]) -> list[int]:
    """How many months back each deal closes, given the deals per month, oldest first."""
    return [11 - index for index, count in enumerate(per_month) for _ in range(count)]


def _load_settings() -> config.Config:
    try:
        return config.load()
    except config.ConfigError as error:
        raise SystemExit(str(error)) from None  # one message, with no traceback


def _confirmed(app_config: config.Config, ask: Callable[[str], str]) -> bool:
    """Only the tests' own databases are reset without asking: anything else holds real records."""
    if app_config.is_test:
        return True
    question = (
        f"This replaces every organization, contact, deal and activity in "
        f"{app_config.database_label} with the sample data. People and their theme choices stay.\n"
        'Type "yes" to carry on: '
    )
    try:
        return ask(question) == "yes"
    except EOFError:  # nobody is there to answer
        return False


def main(
    argv: list[str] | None = None,
    *,
    settings: config.Config | None = None,
    ask: Callable[[str], str] = input,
) -> None:
    """Reset the database named by the settings. `settings` and `ask` stand in for the
    environment and the keyboard in tests."""
    parser = argparse.ArgumentParser(
        description="Reset the Accountable database to the sample data. The database comes "
        "from the settings (see docs/specs/deployment.md), and a Supabase database asks first."
    )
    parser.add_argument(
        "--db",
        type=Path,
        help="reset this SQLite file instead, without asking and without reading the settings",
    )
    args = parser.parse_args(argv)
    app_config = settings or (config.in_test_mode(args.db.resolve()) if args.db else None)
    app_config = app_config or _load_settings()
    if not _confirmed(app_config, ask):
        print("Nothing was changed.")
        return
    db.migrate(app_config.database)
    engine = db.make_engine(app_config.database)
    try:
        with engine.begin() as conn:
            reset(conn)
    finally:
        engine.dispose()
    print(f"Reset {app_config.database_label} to the sample data.")


if __name__ == "__main__":
    main()
