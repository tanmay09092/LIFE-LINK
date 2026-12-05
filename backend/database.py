"""SQLite storage and reproducible, clearly labeled training fixtures."""
from datetime import datetime, timedelta, timezone
from pathlib import Path
import sqlite3
import uuid

from flask import current_app, g


def utc_now():
    return datetime.now(timezone.utc)


def iso_time(moment):
    return moment.isoformat(timespec="milliseconds").replace("+00:00", "Z")


def get_db():
    if "db" not in g:
        db = sqlite3.connect(current_app.config["DATABASE"], timeout=10)
        db.row_factory = sqlite3.Row
        db.execute("PRAGMA foreign_keys = ON")
        g.db = db
    return g.db


def close_db(_error=None):
    db = g.pop("db", None)
    if db is not None:
        db.close()


def initialize():
    path = Path(current_app.config["DATABASE"])
    path.parent.mkdir(parents=True, exist_ok=True)
    db = get_db()
    db.execute("PRAGMA journal_mode = WAL")
    db.executescript("""
        CREATE TABLE IF NOT EXISTS devices (
            id TEXT PRIMARY KEY, key_hash TEXT UNIQUE NOT NULL,
            token_hash TEXT UNIQUE NOT NULL, registered_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS alerts (
            id TEXT PRIMARY KEY, latitude REAL NOT NULL CHECK(latitude BETWEEN -90 AND 90),
            longitude REAL NOT NULL CHECK(longitude BETWEEN -180 AND 180),
            timestamp TEXT NOT NULL, updated_at TEXT NOT NULL, status TEXT NOT NULL,
            priority TEXT NOT NULL, device_id TEXT NOT NULL, verification TEXT NOT NULL,
            source TEXT NOT NULL, incident_id TEXT NOT NULL, report_count INTEGER NOT NULL,
            label TEXT NOT NULL, delivery TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS requests (
            device_id TEXT NOT NULL REFERENCES devices(id), request_id TEXT NOT NULL,
            alert_id TEXT REFERENCES alerts(id), timestamp TEXT NOT NULL, cancelled INTEGER NOT NULL DEFAULT 0,
            PRIMARY KEY(device_id, request_id)
        );
        CREATE TABLE IF NOT EXISTS nodes (
            id TEXT PRIMARY KEY, name TEXT NOT NULL, type TEXT NOT NULL, status TEXT NOT NULL,
            latitude REAL NOT NULL, longitude REAL NOT NULL, source TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
        CREATE INDEX IF NOT EXISTS alerts_by_time ON alerts(timestamp DESC);
        CREATE INDEX IF NOT EXISTS alerts_by_source ON alerts(source, updated_at DESC);
        CREATE INDEX IF NOT EXISTS requests_by_device ON requests(device_id, timestamp);
    """)
    # This marker keeps a restart from seeding a second set of example alerts.
    with db:
        db.execute("BEGIN IMMEDIATE")
        if current_app.config["SEED_DEMO"] and not db.execute(
            "SELECT 1 FROM settings WHERE key='seeded'"
        ).fetchone():
            seed_demo(db)
            db.execute("INSERT INTO settings VALUES ('seeded','1')")


def seed_demo(db):
    records = [
        ("Mattancherry flood report", 9.9582, 76.2594, "active", "critical", "verified"),
        ("Ernakulam evacuation request", 9.9828, 76.2859, "pending", "high", "unverified"),
        ("Willingdon Island welfare check", 9.9587, 76.2754, "active", "high", "verified"),
        ("Fort Kochi access road", 9.9670, 76.2523, "resolved", "normal", "verified"),
        ("Bolgatty repeated report", 9.9899, 76.2670, "pending", "normal", "suspicious"),
        ("Kadavanthra assistance request", 9.9665, 76.2995, "active", "high", "unverified"),
        ("Thevara transport request", 9.9514, 76.2915, "resolved", "normal", "verified"),
        ("Kaloor communication outage", 9.9928, 76.3010, "pending", "high", "unverified"),
    ]
    now = utc_now()
    for index, (label, lat, lon, status, priority, verification) in enumerate(records):
        moment = iso_time(now - timedelta(minutes=4 + index * 8))
        db.execute(
            """INSERT INTO alerts VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
            (str(uuid.uuid4()), lat, lon, moment, moment, status, priority, f"DEMO-{index + 1:03}",
             verification, "demo", str(uuid.uuid4()), 1, label, "delivered")
        )
    db.executemany("INSERT INTO nodes VALUES (?,?,?,?,?,?,?)", [
        ("DEMO-N01", "Command centre", "command", "online", 9.9780, 76.2865, "demo"),
        ("DEMO-N02", "Fort Kochi ground node", "ground", "online", 9.9673, 76.2533, "demo"),
        ("DEMO-N03", "Bolgatty drone relay", "drone", "online", 9.9905, 76.2681, "demo"),
        ("DEMO-N04", "Island relay", "ground", "offline", 9.9590, 76.2770, "demo"),
    ])
