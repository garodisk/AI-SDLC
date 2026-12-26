"""The API's request and response shapes, and the validation of what comes in.

The frontend's TypeScript types are generated from these (`npm run api:types`),
so a change here shows up there as a compile error until it's handled.
"""

from datetime import date, datetime
from typing import Annotated, Literal

from pydantic import (
    BaseModel,
    ConfigDict,
    EmailStr,
    Field,
    StringConstraints,
    field_validator,
    model_validator,
)

Stage = Literal["new", "qualified", "proposal", "negotiation", "won", "lost"]
Status = Literal["lead", "qualified", "customer"]
ActivityType = Literal["note", "call", "email", "stage_change"]
LoggedType = Literal["note", "call", "email"]
Industry = Literal[
    "Software",
    "Financial services",
    "Healthcare",
    "Retail",
    "Manufacturing",
    "Logistics",
    "Education",
    "Media",
    "Professional services",
    "Other",
]
DealFilter = Literal["open", "won", "lost", "all"]
Theme = Literal["light", "dark"]

Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]
ShortText = Annotated[str, StringConstraints(strip_whitespace=True, max_length=120)]


def _blank_to_none(value):
    if isinstance(value, str) and not value.strip():
        return None
    return value


class Model(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# ---------- Organizations ----------


class OrganizationIn(Model):
    name: Name
    website: Annotated[str, StringConstraints(strip_whitespace=True, max_length=300)] | None = None
    industry: Industry | None = None
    notes: Annotated[str, StringConstraints(max_length=5000)] | None = None

    _blanks = field_validator("website", "industry", "notes", mode="before")(_blank_to_none)

    @field_validator("website")
    @classmethod
    def _add_scheme(cls, value: str | None) -> str | None:
        if value and not value.lower().startswith(("http://", "https://")):
            return "https://" + value
        return value


class Organization(Model):
    id: int
    name: str
    website: str | None
    industry: Industry | None
    notes: str | None
    created_at: datetime
    updated_at: datetime


class OrganizationRow(Organization):
    contact_count: int
    open_deal_count: int
    open_value: int


# ---------- Contacts ----------


class ContactIn(Model):
    name: Name
    email: EmailStr | None = None
    phone: ShortText | None = None
    job_title: ShortText | None = None
    organization_id: int | None = None
    status: Status = "lead"

    _blanks = field_validator("email", "phone", "job_title", mode="before")(_blank_to_none)


class Contact(Model):
    id: int
    name: str
    email: str | None
    phone: str | None
    job_title: str | None
    organization_id: int | None
    organization_name: str | None
    status: Status
    created_at: datetime
    updated_at: datetime


# ---------- Deals ----------


class DealIn(Model):
    name: Name
    organization_id: int
    contact_id: int | None = None
    stage: Stage = "new"
    value: int = Field(ge=0)
    probability: int | None = Field(
        default=None,
        ge=0,
        le=100,
        description="Only when set by hand. Left out, the stage's usual probability applies.",
    )
    close_date: date


class Deal(Model):
    id: int
    name: str
    organization_id: int
    organization_name: str
    contact_id: int | None
    contact_name: str | None
    stage: Stage
    value: int
    probability: int
    expected_revenue: float
    close_date: date
    position: int
    is_late: bool
    created_at: datetime
    updated_at: datetime


class MoveIn(Model):
    stage: Stage
    index: int = Field(
        ge=0, description="The card's place in the target column, from 0 at the top."
    )


# ---------- Activities ----------


class ActivityIn(Model):
    type: LoggedType
    contact_id: int | None = None
    deal_id: int | None = None
    description: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)
    ]
    occurred_at: datetime | None = None
    follow_up_date: date | None = None

    @model_validator(mode="after")
    def _one_parent(self):
        if (self.contact_id is None) == (self.deal_id is None):
            raise ValueError("An activity belongs to exactly one contact or one deal.")
        return self


class ActivityUpdate(Model):
    type: LoggedType
    description: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)
    ]
    occurred_at: datetime
    follow_up_date: date | None = None


class DoneIn(Model):
    done: bool


class Activity(Model):
    id: int
    type: ActivityType
    contact_id: int | None
    contact_name: str | None
    deal_id: int | None
    deal_name: str | None
    description: str
    occurred_at: datetime
    follow_up_date: date | None
    done: bool
    is_overdue: bool
    created_at: datetime
    updated_at: datetime


# ---------- Record pages ----------


class OrganizationDetail(Organization):
    contacts: list[Contact]
    deals: list[Deal]


class ContactDetail(Contact):
    deals: list[Deal]
    timeline: list[Activity]


class DealDetail(Deal):
    timeline: list[Activity]


class DeleteImpact(Model):
    contacts: int = 0
    deals: int = 0
    activities: int = 0


# ---------- Pipeline ----------


class Column(Model):
    stage: Stage
    deals: list[Deal]
    count: int
    value: int
    expected_revenue: float


class Board(Model):
    columns: list[Column]
    open_count: int
    open_value: int
    expected_revenue: float
    late_count: int
    won_this_month_count: int
    won_this_month_value: int


# ---------- Settings ----------


class Settings(Model):
    theme: Theme


class SettingsUpdate(Model):
    """Any preference left out stays as it is."""

    theme: Theme | None = None


# ---------- Dashboard ----------


class Headline(Model):
    revenue_this_month: int
    revenue_last_month: int
    open_count: int
    open_value: int
    late_count: int
    expected_revenue: float
    won_count: int = Field(description="Won in the last 12 months.")
    lost_count: int = Field(description="Lost in the last 12 months.")
    win_rate: float | None = Field(description="Won ÷ (won + lost), 0–1; None with nothing closed.")


class Month(Model):
    month: str = Field(description="YYYY-MM")
    revenue: int
    won_count: int
    lost_count: int


class StageFigures(Model):
    stage: Stage
    count: int
    value: int
    expected_revenue: float


class FunnelStep(Model):
    stage: Stage
    count: int = Field(
        description="Deals at this stage or past it, created in the last 12 months, Lost left out."
    )
    value: int


class Dashboard(Model):
    today: date
    headline: Headline
    months: list[Month]
    by_stage: list[StageFigures]
    funnel: list[FunnelStep]
    follow_ups: list[Activity]
    recent_activity: list[Activity]
