import pytest

from .conftest import TODAY


@pytest.fixture
def board(client, make):
    """Three New cards (top to bottom: c, b, a) and two Qualified (e, d)."""
    org = make.org()
    ids = {}
    for name in "abc":
        ids[name] = make.deal(org, name, stage="new")["id"]
    for name in "de":
        ids[name] = make.deal(org, name, stage="qualified")["id"]
    return ids


def column(client, stage):
    board = client.get("/api/pipeline").json()
    col = next(c for c in board["columns"] if c["stage"] == stage)
    return [d["name"] for d in col["deals"]], [d["position"] for d in col["deals"]]


def move(client, deal_id, stage, index):
    response = client.post(f"/api/deals/{deal_id}/move", json={"stage": stage, "index": index})
    assert response.status_code == 200, response.text
    return response.json()


def test_new_deals_go_to_the_top(client, board):
    assert column(client, "new") == (["c", "b", "a"], [0, 1, 2])


def test_move_within_a_column(client, board):
    move(client, board["c"], "new", 2)
    assert column(client, "new") == (["b", "a", "c"], [0, 1, 2])
    move(client, board["a"], "new", 0)
    assert column(client, "new") == (["a", "b", "c"], [0, 1, 2])


@pytest.mark.parametrize(
    "index,expected",
    [(0, ["b", "e", "d"]), (1, ["e", "b", "d"]), (2, ["e", "d", "b"]), (99, ["e", "d", "b"])],
)
def test_move_to_another_column(client, board, index, expected):
    move(client, board["b"], "qualified", index)
    assert column(client, "qualified") == (expected, [0, 1, 2])
    assert column(client, "new") == (["c", "a"], [0, 1])


def test_move_to_an_empty_column(client, board):
    move(client, board["a"], "proposal", 0)
    assert column(client, "proposal") == (["a"], [0])


def test_moves_persist_and_return_the_board(client, board):
    returned = move(client, board["a"], "qualified", 1)
    assert returned == client.get("/api/pipeline").json()


def test_totals(client, make):
    org = make.org()
    make.deal(org, "n1", stage="new", value=10000)
    make.deal(org, "n2", stage="new", value=30000, close_date="2026-12-01")
    make.deal(org, "p1", stage="proposal", value=20000)
    make.deal(org, "w1", stage="won", value=50000, close_date=TODAY.isoformat())
    make.deal(org, "w2", stage="won", value=7000, close_date="2026-11-30")
    make.deal(org, "l1", stage="lost", value=9000)
    board = client.get("/api/pipeline").json()
    cols = {c["stage"]: c for c in board["columns"]}
    assert [c["stage"] for c in board["columns"]] == [
        "new",
        "qualified",
        "proposal",
        "negotiation",
        "won",
        "lost",
    ]
    assert (cols["new"]["count"], cols["new"]["value"], cols["new"]["expected_revenue"]) == (
        2,
        40000,
        4000,
    )
    assert cols["proposal"]["expected_revenue"] == 10000
    assert cols["won"]["value"] == 57000 and cols["won"]["expected_revenue"] == 0
    assert board["open_count"] == 3 and board["open_value"] == 60000
    assert board["expected_revenue"] == 14000
    assert board["late_count"] == 1
    assert (board["won_this_month_count"], board["won_this_month_value"]) == (1, 50000)


def test_a_move_changes_totals(client, board):
    move(client, board["a"], "won", 0)
    after = client.get("/api/pipeline").json()
    assert after["open_count"] == 4
    assert after["won_this_month_count"] == 1


def test_bad_moves(client, board):
    assert client.post("/api/deals/999/move", json={"stage": "new", "index": 0}).status_code == 404
    assert (
        client.post(f"/api/deals/{board['a']}/move", json={"stage": "done", "index": 0}).status_code
        == 422
    )
    assert (
        client.post(f"/api/deals/{board['a']}/move", json={"stage": "new", "index": -1}).status_code
        == 422
    )


def test_edit_to_a_new_stage_puts_the_card_on_top(client, board):
    deal = client.get(f"/api/deals/{board['a']}").json()
    body = {k: deal[k] for k in ("name", "organization_id", "contact_id", "value", "close_date")}
    client.put(f"/api/deals/{board['a']}", json={**body, "stage": "qualified"})
    assert column(client, "qualified") == (["a", "e", "d"], [0, 1, 2])
    assert column(client, "new") == (["c", "b"], [0, 1])


def test_the_board_names_who_added_and_last_moved_each_card(client, board, as_person):
    returned = client.post(
        f"/api/deals/{board['a']}/move",
        json={"stage": "qualified", "index": 0},
        headers=as_person("sam.ortiz@acme.com"),
    ).json()
    for cards in (returned, client.get("/api/pipeline").json()):
        by_name = {d["name"]: d for col in cards["columns"] for d in col["deals"]}
        assert by_name["a"]["changed_by"] == "Sam Ortiz"
        assert by_name["a"]["added_by"] == "Test"
        assert by_name["b"]["changed_by"] == "Test"  # renumbered, not changed
