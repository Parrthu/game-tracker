"""Exercise the library API without registering accounts or opening a network socket."""
from concurrent.futures import ThreadPoolExecutor
import sqlite3

from fastapi.testclient import TestClient
from library_fixture import app, database
from app.core.security import get_password_hash, verify_password


def execute(sql, values=()):
    with sqlite3.connect(database) as connection:
        return connection.execute(sql, values).fetchall()


def require(response, code):
    assert response.status_code == code, (response.status_code, response.text)
    if response.content and response.headers.get("content-type") == "application/json":
        return response.json()
    return None


def run():
    synthetic_text = "paper-airship-fixture"
    assert verify_password(synthetic_text, get_password_hash(synthetic_text))
    with TestClient(app, raise_server_exceptions=False) as client:
        assert require(client.get("/health"), 200)["status"] == "healthy"
        assert require(client.get("/games/library"), 200) == []
        assert require(client.get("/games/all"), 200) == []
        assert require(client.get("/games/library/stats"), 200)["total_games"] == 0
        assert execute("SELECT COUNT(*) FROM users") == [(0,)]

        for name in ("   ", "x" * 256):
            require(client.post("/games/library/manual", json={"name": name}), 422)

        body = {"name": "  Moss Signal Relay  ", "platform": "pc", "status": "not_started"}
        first = require(client.post("/games/library/manual", json=body), 201)
        path = f"/games/library/{first['id']}"
        assert first["game"]["name"] == "Moss Signal Relay"
        assert first["platform"] == "pc"
        assert require(client.post("/games/library/manual", json={"name": "moss signal relay"}), 409)["detail"] == "游戏已在库中"
        assert require(client.get("/games/library/stats"), 200)["total_games"] == 1
        assert require(client.get("/games/all"), 200) == []
        assert require(client.get("/games/search", params={"q": "Moss"}), 200) == []
        second = {"x-fixture-owner": "second"}
        assert require(client.get("/games/library", headers=second), 200) == []
        assert require(client.post("/games/library", json={"game_id": first["game_id"]}, headers=second), 404)
        assert require(client.post("/games/library/manual", json=body, headers=second), 201)["id"] != first["id"]

        updated = require(client.put(path, json={"status": "playing", "user_rating": 8}), 200)
        assert updated["started_at"] and updated["user_rating"] == 8
        assert updated["game"]["name"] == "Moss Signal Relay"
        require(client.put(path, json={"user_rating": 30}), 422)
        assert require(client.get(path), 200)["user_rating"] == 8

        execute("CREATE TRIGGER fixture_update_failure BEFORE UPDATE ON user_games "
                "BEGIN SELECT RAISE(ABORT, 'fixture update failure'); END")
        require(client.put(path, json={"status": "completed"}), 500)
        assert require(client.get(path), 200)["status"] == "playing"
        execute("DROP TRIGGER fixture_update_failure")
        completed = require(client.put(path, json={"status": "completed", "user_rating": None}), 200)
        assert completed["completed_at"] and completed["started_at"] == updated["started_at"]
        assert completed["user_rating"] is None
        assert require(client.get("/games/library/stats"), 200)["completed_count"] == 1

        matches = require(client.get("/games/library", params={"search": " MOSS ", "platform": "pc", "status": "completed"}), 200)
        assert [item["id"] for item in matches] == [first["id"]]
        for filters in ({"search": "%"}, {"search": "_"}, {"status": "playing"}, {"platform": "other"}):
            assert require(client.get("/games/library", params=filters), 200) == []

        execute("CREATE TRIGGER fixture_add_failure BEFORE INSERT ON user_games "
                "BEGIN SELECT RAISE(ABORT, 'fixture creation failure'); END")
        require(client.post("/games/library/manual", json={"name": "Paper Orbit Wharf"}), 500)
        assert execute("SELECT id FROM games WHERE name = 'Paper Orbit Wharf'") == []
        assert execute("SELECT game_id FROM manual_games WHERE normalized_name = 'paper orbit wharf'") == []
        execute("DROP TRIGGER fixture_add_failure")

        def add_same_title(_):
            return client.post("/games/library/manual", json={"name": "Paper Orbit Wharf"}).status_code

        with ThreadPoolExecutor(max_workers=2) as workers:
            assert sorted(workers.map(add_same_title, range(2))) == [201, 409]

        require(client.delete(path), 204)
        assert require(client.get("/games/search", params={"q": "Moss"}), 200) == []
        assert execute("SELECT id FROM games WHERE id = ?", (first["game_id"],)) == []
        first = require(client.post("/games/library/manual", json=body), 201)
        catalog_id = execute("INSERT INTO games(name) VALUES ('Velvet Comet Workshop') RETURNING id")[0][0]
        catalog_record = require(client.post("/games/library", json={"game_id": catalog_id}), 201)
        assert catalog_record["game"]["name"] == "Velvet Comet Workshop"
        require(client.post("/games/library", json={"game_id": catalog_id}), 400)
        require(client.put(f"/games/library/{catalog_record['id']}", json={"status": "playing"}), 200)
        assert require(client.get("/games/search", params={"q": "VELVET"}), 200)[0]["id"] == catalog_id

    with TestClient(app) as client:
        assert require(client.get(f"/games/library/{first['id']}"), 200)["game"]["name"] == "Moss Signal Relay"
        assert require(client.get(f"/games/library/{catalog_record['id']}"), 200)["status"] == "playing"
        assert execute("SELECT COUNT(*) FROM users") == [(0,)]
    print("Library API flow passed (temporary SQLite; no account rows or network socket).")


if __name__ == "__main__":
    run()
