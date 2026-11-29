import sqlite3

from fastapi import FastAPI
from fastapi.testclient import TestClient

from gateway.visitors import COOKIE, router


def client():
    app = FastAPI()
    app.include_router(router)
    return TestClient(app, base_url="https://testserver/v1/visitor/")


def test_visitor_lifecycle(tmp_path, monkeypatch):
    store = tmp_path / "visitors.db"
    monkeypatch.setenv("AGENTGATE_VISITOR_DB", str(store))
    account = {"email": "visitor@example.org", "password": "example password", "pin": "012345"}
    browser = client()
    assert browser.get("samples/allow").status_code == 401
    signed_up = browser.post("signup", json=account)
    assert signed_up.json() == {"state": "unlocked"}
    assert "HttpOnly" in signed_up.headers["set-cookie"]
    assert "Secure" in signed_up.headers["set-cookie"]
    assert (
        browser.post("signup", json={**account, "email": account["email"].upper()}).status_code
        == 409
    )
    for name, outcome in [("allow", "ALLOW"), ("approval", "ESCALATE"), ("breaker", "DENY")]:
        sample = browser.get("samples/" + name).json()
        assert sample["decision"] == outcome and sample["checks"]
    assert browser.get("samples/allow").json()["receiptLinked"]
    assert browser.post("logout").status_code == 200
    assert browser.get("samples/allow").status_code == 401

    # Recreate the app against the same store.
    browser = client()
    login = {key: account[key] for key in ("email", "password")}
    assert browser.post("login", json={**login, "password": "incorrect"}).status_code == 401
    assert browser.post("login", json=login).json()["state"] == "locked"
    pending = browser.cookies.get(COOKIE)
    assert browser.get("samples/allow").status_code == 403
    assert browser.post("unlock", json={"pin": "000000"}).status_code == 403
    assert browser.post("unlock", json={"pin": account["pin"]}).json()["state"] == "unlocked"
    assert browser.cookies.get(COOKIE) != pending
    assert browser.get("session").json()["state"] == "unlocked"
    with sqlite3.connect(store) as db:
        assert db.execute("SELECT password,pin FROM visitor").fetchone() != (
            account["password"],
            account["pin"],
        )
        db.execute("UPDATE visitor_session SET expires=0")
    assert browser.get("session").json()["state"] == "anonymous"
    assert browser.get("samples/allow").status_code == 401


def test_pin_throttle_survives_new_login(tmp_path, monkeypatch):
    monkeypatch.setenv("AGENTGATE_VISITOR_DB", str(tmp_path / "visitors.db"))
    browser = client()
    login = {"email": "visitor@example.org", "password": "example password"}
    assert browser.post("signup", json={**login, "pin": "123456"}).status_code == 200
    browser.post("logout")
    for _ in range(8):
        assert browser.post("login", json={**login, "password": "wrong"}).status_code == 401
    assert browser.post("login", json=login).status_code == 429
    with sqlite3.connect(tmp_path / "visitors.db") as db:
        db.execute("UPDATE visitor_limit SET until=0")
    assert browser.post("login", json=login).status_code == 200
    for _ in range(5):
        assert browser.post("unlock", json={"pin": "000000"}).status_code == 403
    browser.post("login", json=login)
    assert browser.post("unlock", json={"pin": "123456"}).status_code == 429
