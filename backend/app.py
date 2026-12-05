"""Run with python app.py. The local Vite frontend proxies /api to port 5050."""
import os
from pathlib import Path
import sqlite3
import uuid

from flask import Flask, jsonify
from werkzeug.exceptions import HTTPException

from alerts import api
from database import close_db, get_db, initialize, iso_time, utc_now
from helpers import body, choice, coordinates, device, digest, short_text, valid_uuid, visible


def create_app(config=None):
    app = Flask(__name__)
    app.config.from_mapping(
        DATABASE=os.getenv("LIFELINK_DATABASE", str(Path(__file__).parent / "instance" / "life-link.sqlite3")),
        OPERATOR_TOKEN=os.getenv("LIFELINK_OPERATOR_TOKEN", ""),
        MAX_CONTENT_LENGTH=16 * 1024,
        SEED_DEMO=True,
    )
    if config:
        app.config.update(config)
    app.teardown_appcontext(close_db)
    with app.app_context():
        initialize()
    app.register_blueprint(api)

    @app.after_request
    def private_response(response):
        response.headers["Cache-Control"] = "no-store"
        response.headers["X-Content-Type-Options"] = "nosniff"
        return response

    @app.errorhandler(HTTPException)
    def http_error(error):
        return jsonify(error=error.description), error.code

    @app.errorhandler(sqlite3.OperationalError)
    def database_busy(error):
        app.logger.error("Database operation failed: %s", error)
        return jsonify(error="Storage is unavailable. Retry the same request shortly."), 503

    @app.get("/api/health")
    def health():
        get_db().execute("SELECT 1")
        return jsonify(status="online", system="LIFE-LINK", mode="prototype")

    @app.post("/api/devices")
    def register_device():
        key = valid_uuid(body().get("client_key"), "client_key")
        # The browser-generated secret permits registration retries without
        # fingerprinting the visitor or saving a reusable token in plaintext.
        token = digest("lifelink-device-v1:" + key)
        db = get_db()
        with db:
            db.execute("BEGIN IMMEDIATE")
            db.execute(
                "INSERT OR IGNORE INTO devices VALUES (?,?,?,?)",
                ("DEV-" + str(uuid.uuid4()), digest(key), digest(token), iso_time(utc_now())),
            )
            record = db.execute("SELECT id FROM devices WHERE key_hash=?", (digest(key),)).fetchone()
        return jsonify(device_id=record["id"], device_token=token)

    @app.get("/api/nodes")
    def list_nodes():
        rows = get_db().execute("SELECT * FROM nodes ORDER BY name")
        return jsonify(nodes=[dict(row) for row in rows])

    @app.post("/api/nodes")
    def register_node():
        device()
        data = body()
        name = short_text(data.get("name"), "name")
        node_type = choice(data.get("type"), ("drone", "ground", "command"), "type")
        status = choice(data.get("status", "online"), ("online", "offline"), "status")
        lat, lon = coordinates(data)
        node_id = str(uuid.uuid4())
        db = get_db()
        with db:
            db.execute("INSERT INTO nodes VALUES (?,?,?,?,?,?,?)", (node_id, name, node_type, status, lat, lon, "simulation"))
        return jsonify(node=dict(db.execute("SELECT * FROM nodes WHERE id=?", (node_id,)).fetchone())), 201

    @app.get("/api/stats")
    def stats():
        scope, parameters = visible()
        db = get_db()
        counts = db.execute(
            """SELECT COUNT(*) AS total, COUNT(*) FILTER (WHERE status='active') AS active,
               COUNT(*) FILTER (WHERE status='resolved') AS resolved,
               COUNT(*) FILTER (WHERE status='pending') AS pending,
               COUNT(*) FILTER (WHERE verification='suspicious' AND status!='cancelled') AS suspicious
               FROM alerts WHERE """ + scope, parameters
        ).fetchone()
        nodes = db.execute(
            """SELECT COUNT(*) AS nodes, COUNT(*) FILTER (WHERE status='online') AS online_nodes,
               COUNT(*) FILTER (WHERE type='drone' AND status='online') AS relays FROM nodes"""
        ).fetchone()
        return jsonify(**dict(counts), nodes=nodes["nodes"], online_nodes=nodes["online_nodes"], relay_online=nodes["relays"] > 0)

    return app


if __name__ == "__main__":
    create_app().run(host="127.0.0.1", port=int(os.getenv("LIFELINK_PORT", 5050)))
