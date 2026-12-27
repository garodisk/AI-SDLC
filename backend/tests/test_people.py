"""People: names and initials made from an email, remembering who signed in, and authors."""

import pytest
from sqlalchemy import event, func, select

from backend.app import people
from backend.app.auth import Person
from backend.app.db import contacts as contacts_table
from backend.app.db import deals as deals_table
from backend.app.db import organizations
from backend.app.db import people as people_table


@pytest.mark.parametrize(
    ("email", "name", "initials"),
    [
        ("maya.chen@acme.com", "Maya Chen", "MC"),
        ("dev@acme.com", "Dev", "D"),
        ("maya_chen@acme.com", "Maya Chen", "MC"),
        ("maya-chen@acme.com", "Maya Chen", "MC"),
        ("maya.chen2@acme.com", "Maya Chen", "MC"),
        ("42.maya.chen@acme.com", "Maya Chen", "MC"),
        ("maya.chen+crm@acme.com", "Maya Chen", "MC"),
        ("maya.chen+a.b@acme.com", "Maya Chen", "MC"),
        ("maya..chen@acme.com", "Maya Chen", "MC"),
        ("anna.maria.garcia@acme.com", "Anna Maria Garcia", "AG"),
        ("MAYA.CHEN@ACME.COM", "Maya Chen", "MC"),
        ("élodie.durand@acme.com", "Élodie Durand", "ÉD"),
        ("1234@acme.com", "1234@acme.com", "1"),
        ("+crm@acme.com", "+crm@acme.com", "+"),
        ("._-@acme.com", "._-@acme.com", "."),
    ],
)
def test_the_name_and_initials_come_from_the_email(email, name, initials):
    assert people.name_of(email) == name
    assert people.initials_of(email) == initials


@pytest.fixture
def stored(engine):
    def rows():
        with engine.connect() as conn:
            return conn.execute(select(people_table.c.id, people_table.c.email)).all()

    return rows


def test_a_person_is_remembered_the_first_time(engine, stored):
    people.remember(engine, Person("p-1", "maya.chen@acme.com"))

    assert stored() == [("p-1", "maya.chen@acme.com")]


def test_a_repeat_is_harmless(engine, stored):
    for _ in range(3):
        people.remember(engine, Person("p-1", "maya.chen@acme.com"))

    assert stored() == [("p-1", "maya.chen@acme.com")]


def test_the_email_is_updated_when_it_changes(engine, stored):
    people.remember(engine, Person("p-1", "maya.chen@acme.com"))
    people.remember(engine, Person("p-1", "maya.lee@acme.com"))

    assert stored() == [("p-1", "maya.lee@acme.com")]


def test_two_people_are_two_rows(engine, stored):
    people.remember(engine, Person("p-1", "maya.chen@acme.com"))
    people.remember(engine, Person("p-2", "dev@acme.com"))

    assert len(stored()) == 2


def test_two_first_requests_at_once_add_the_person_once(engine, stored):
    """The other request's insert lands between our read and our insert."""
    person = Person("p-1", "maya.chen@acme.com")
    raced = []

    @event.listens_for(engine, "before_cursor_execute")
    def other_request_gets_there_first(_conn, _cursor, statement, _params, _context, _many):
        if statement.startswith("INSERT INTO people") and not raced:
            raced.append(True)
            people.remember(engine, person)

    people.remember(engine, person)

    assert raced
    assert stored() == [("p-1", "maya.chen@acme.com")]


def test_a_person_is_remembered_when_their_token_is_first_accepted(client, stored):
    client.get("/api/me")
    client.get("/api/me")

    assert [email for _id, email in stored()] == ["test@accountable.test"]


def test_the_stamps_for_a_new_record_name_the_person_twice():
    person = Person("p-1", "maya.chen@acme.com")

    assert people.stamp_created(person) == {"created_by": "p-1", "updated_by": "p-1"}
    assert people.stamp_updated(person) == {"updated_by": "p-1"}


def test_sample_data_has_no_author_to_stamp():
    assert people.stamp_created(None) == {"created_by": None, "updated_by": None}
    assert people.stamp_updated(None) == {"updated_by": None}


def test_the_author_join_gives_the_names_of_who_added_and_changed_a_row(engine):
    maya, dev = Person("p-1", "maya.chen@acme.com"), Person("p-2", "dev@acme.com")
    for person in (maya, dev):
        people.remember(engine, person)
    with engine.begin() as conn:
        for name, added, changed in (("Both", maya, dev), ("Sample", None, None)):
            conn.execute(
                organizations.insert().values(
                    name=name,
                    created_by=added and added.id,
                    updated_by=changed and changed.id,
                    created_at=func.now(),
                    updated_at=func.now(),
                )
            )

        query = people.with_authors(select(organizations.c.name), organizations)
        found = {
            row["name"]: people.author_names(row) for row in conn.execute(query).mappings().all()
        }

    assert found == {
        "Both": {"added_by": "Maya Chen", "changed_by": "Dev"},
        "Sample": {"added_by": None, "changed_by": None},
    }


def test_the_author_join_works_on_a_select_that_already_joins_other_tables(engine, make):
    maya = Person("p-1", "maya.chen@acme.com")
    people.remember(engine, maya)
    org = make.org()
    deal = make.deal(org)
    with engine.begin() as conn:
        conn.execute(deals_table.update().values(created_by=maya.id, updated_by=maya.id))
        query = people.with_authors(
            select(deals_table, organizations.c.name.label("organization_name"))
            .select_from(
                deals_table.join(
                    organizations, deals_table.c.organization_id == organizations.c.id
                ).outerjoin(contacts_table, deals_table.c.contact_id == contacts_table.c.id)
            )
            .where(deals_table.c.id == deal["id"]),
            deals_table,
        )
        rows = conn.execute(query).mappings().all()

    assert len(rows) == 1
    assert people.author_names(rows[0]) == {"added_by": "Maya Chen", "changed_by": "Maya Chen"}
    assert rows[0]["organization_name"] == org["name"]
