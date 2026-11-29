"""Visitor accounts for the recorded public demos, independent of banking identities."""

import hashlib
import json
import os
import re
import secrets
import sqlite3
import time
from collections.abc import Iterator
from contextlib import closing
from pathlib import Path
from typing import Annotated

from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field


def visitor_request(request: Request, response: Response) -> None:
    response.headers["Cache-Control"] = "no-store"
    if request.method == "POST" and request.headers.get("sec-fetch-site") == "cross-site":
        raise HTTPException(403, "Use the account page on this site.")


router = APIRouter(
    prefix="/v1/visitor", include_in_schema=False, dependencies=[Depends(visitor_request)]
)
hasher = PasswordHasher()
COOKIE = "ag_visitor"
SESSION_AGE = 8 * 60 * 60
TRACES = Path(__file__).resolve().parents[1] / "frontend/src/pages/demo/traces"


def database() -> Iterator[sqlite3.Connection]:
    path = Path(os.getenv("AGENTGATE_VISITOR_DB", "runtime/visitors.db"))
    path.parent.mkdir(parents=True, exist_ok=True)
    with closing(sqlite3.connect(path, timeout=10, check_same_thread=False)) as db:
        db.row_factory = sqlite3.Row
        db.executescript("""
            CREATE TABLE IF NOT EXISTS visitor (
                email TEXT PRIMARY KEY, password TEXT NOT NULL, pin TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS visitor_session (
                token TEXT PRIMARY KEY, email TEXT NOT NULL, unlocked INTEGER, expires INTEGER);
            CREATE TABLE IF NOT EXISTS visitor_limit (
                scope TEXT PRIMARY KEY, count INTEGER NOT NULL, until INTEGER NOT NULL);
        """)
        yield db


DB = Annotated[sqlite3.Connection, Depends(database)]


class Login(BaseModel):
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=1, max_length=128)


class Pin(BaseModel):
    pin: str = Field(pattern=r"^[0-9]{6}$")


class Signup(Login, Pin):
    password: str = Field(min_length=10, max_length=128)


def throttle(db: sqlite3.Connection, scope: str, maximum: int) -> None:
    now = int(time.time())
    with db:
        db.execute("DELETE FROM visitor_limit WHERE until <= ?", (now,))
        row = db.execute(
            """
            INSERT INTO visitor_limit VALUES (?, 1, ?)
            ON CONFLICT(scope) DO UPDATE SET count=count+1 RETURNING count
        """,
            (scope, now + 300),
        ).fetchone()
    if row[0] > maximum:
        raise HTTPException(429, "Too many attempts. Try again in five minutes.")


def token_key(request: Request) -> str:
    return hashlib.sha256(request.cookies.get(COOKIE, "").encode()).hexdigest()


def session(db: sqlite3.Connection, request: Request):
    return db.execute(
        "SELECT * FROM visitor_session WHERE token=? AND expires>?",
        (token_key(request), time.time()),
    ).fetchone()


def issue(db: sqlite3.Connection, request: Request, response: Response, email: str, unlocked: bool):
    raw = secrets.token_urlsafe(32)
    now = int(time.time())
    lifetime = SESSION_AGE if unlocked else 300
    db.execute("DELETE FROM visitor_session WHERE expires<=? OR token=?", (now, token_key(request)))
    db.execute(
        "INSERT INTO visitor_session VALUES (?, ?, ?, ?)",
        (
            hashlib.sha256(raw.encode()).hexdigest(),
            email,
            unlocked,
            now + lifetime,
        ),
    )
    response.set_cookie(
        COOKIE,
        raw,
        max_age=lifetime,
        httponly=True,
        samesite="strict",
        secure=request.url.scheme == "https" or os.getenv("AGENTGATE_PROFILE") == "real",
    )
    return {"state": "unlocked" if unlocked else "locked"}


def matches(encoded: str, supplied: str) -> bool:
    try:
        return hasher.verify(encoded, supplied)
    except VerifyMismatchError:
        return False


@router.get("/session")
def status(request: Request, db: DB):
    row = session(db, request)
    if not row:
        return {"state": "anonymous"}
    return {"state": "unlocked" if row["unlocked"] else "locked", "expiresAt": row["expires"]}


@router.post("/signup")
def signup(body: Signup, request: Request, response: Response, db: DB):
    email = body.email.strip().casefold()
    if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", email):
        raise HTTPException(422, "Enter a valid email address.")
    throttle(db, "signup:" + (request.client.host if request.client else "unknown"), 30)
    password_hash, pin_hash = hasher.hash(body.password), hasher.hash(body.pin)
    with db:
        try:
            db.execute("INSERT INTO visitor VALUES (?, ?, ?)", (email, password_hash, pin_hash))
        except sqlite3.IntegrityError as exc:
            raise HTTPException(
                409, "This email already has an account. Log in to continue."
            ) from exc
        return issue(db, request, response, email, True)


@router.post("/login")
def login(body: Login, request: Request, response: Response, db: DB):
    email = body.email.strip().casefold()
    scope = "login:" + email
    throttle(db, scope, 8)
    row = db.execute("SELECT password FROM visitor WHERE email=?", (email,)).fetchone()
    if not row or not matches(row["password"], body.password):
        raise HTTPException(401, "Check your email and password.")
    with db:
        db.execute("DELETE FROM visitor_limit WHERE scope=?", (scope,))
        return issue(db, request, response, email, False)


@router.post("/unlock")
def unlock(body: Pin, request: Request, response: Response, db: DB):
    row = session(db, request)
    if not row:
        raise HTTPException(401, "Your session expired. Log in again.")
    scope = "pin:" + row["email"]
    throttle(db, scope, 5)
    account = db.execute("SELECT pin FROM visitor WHERE email=?", (row["email"],)).fetchone()
    if not matches(account["pin"], body.pin):
        raise HTTPException(403, "That PIN does not match. Try again.")
    with db:
        consumed = db.execute(
            "DELETE FROM visitor_session WHERE token=? AND expires>?", (row["token"], time.time())
        )
        if not consumed.rowcount:
            raise HTTPException(401, "Your session expired. Log in again.")
        db.execute("DELETE FROM visitor_limit WHERE scope=?", (scope,))
        return issue(db, request, response, row["email"], True)


@router.post("/logout")
def logout(request: Request, response: Response, db: DB):
    with db:
        db.execute("DELETE FROM visitor_session WHERE token=?", (token_key(request),))
    response.delete_cookie(COOKIE)
    return {"state": "anonymous"}


@router.get("/samples/{name}")
def sample(name: str, request: Request, db: DB):
    row = session(db, request)
    if not row or not row["unlocked"]:
        raise HTTPException(403 if row else 401, "Unlock your account to explore.")
    if name not in {"allow", "breaker", "approval"}:
        raise HTTPException(404, "Unknown sample.")
    trace = json.loads((TRACES / f"{name}.json").read_text(encoding="utf-8"))
    checks = [event["data"] for event in trace["events"] if event["event_type"] == "gate.step"]
    return {
        "receiptLinked": any(
            receipt["event_type"] == "dispute.receipt.v1"
            and bank["event_type"] == "bank.executed"
            and receipt["prev_hash"] == bank["entry_hash"]
            for bank, receipt in zip(trace["audit"], trace["audit"][1:], strict=False)
        ),
        "amount": trace["request"]["amount_paise"] / 100,
        "checks": [
            {"stage": step["stage"], "name": step["check"], "status": step["status"]}
            for step in checks
        ],
        "decision": next(
            e["data"]["decision"] for e in trace["events"] if e["event_type"] == "policy.decision"
        ),
    }
