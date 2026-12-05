"""SOS registration, rate control and operator review endpoints."""
import uuid

from flask import Blueprint, jsonify, request
from werkzeug.exceptions import BadRequest, NotFound

from database import get_db, iso_time, utc_now
from helpers import BURST_LIMIT, BURST_SECONDS, body, choice, coordinates, device, find_group, recent_count, short_text, valid_uuid, visible

api = Blueprint("alerts", __name__, url_prefix="/api")
STATUSES = ("pending", "active", "resolved", "cancelled")
PRIORITIES = ("normal", "high", "critical")
VERIFICATIONS = ("unverified", "verified", "suspicious")


def read_alert(alert_id):
    row = get_db().execute("SELECT * FROM alerts WHERE id=?", (alert_id,)).fetchone()
    return dict(row)


def submitted_location(data):
    lat, lon = coordinates(data)
    source = choice(data.get("source", "gps"), ("gps", "simulation"), "source")
    return lat, lon, source


@api.get("/alerts")
def list_alerts():
    scope, parameters = visible()
    filters = [scope]
    values = list(parameters)
    for field, options in [("status", STATUSES), ("priority", PRIORITIES), ("verification", VERIFICATIONS)]:
        if field in request.args:
            filters.append(field + "=?")
            values.append(choice(request.args[field], options, field))
    sql = "SELECT * FROM alerts WHERE " + " AND ".join(filters) + " ORDER BY timestamp DESC, rowid DESC"
    return jsonify(alerts=[dict(row) for row in get_db().execute(sql, values)])


@api.post("/alerts/check")
def check_duplicate():
    device_id, data = device(), body()
    lat, lon, source = submitted_location(data)
    _, own = find_group(source, device_id, lat, lon)
    return jsonify(duplicate=bool(own), alert_id=own["id"] if own else None, rate_limited=recent_count(device_id) >= BURST_LIMIT)


@api.get("/rate-limit")
def rate_limit():
    count = recent_count(device())
    return jsonify(count=count, limit=BURST_LIMIT, window_seconds=BURST_SECONDS, rate_limited=count >= BURST_LIMIT)


@api.post("/alerts")
def register_alert():
    device_id, data = device(), body()
    request_id = valid_uuid(data.get("request_id"), "request_id")
    lat, lon, source = submitted_location(data)
    label = short_text(data.get("label", "Browser GPS test SOS" if source == "gps" else "Scenario SOS"), "label")
    db = get_db()
    # Serialize the check and insert. Rapid taps and retrying tabs must agree
    # on a single result for each device/request pair.
    with db:
        db.execute("BEGIN IMMEDIATE")
        previous = db.execute("SELECT * FROM requests WHERE device_id=? AND request_id=?", (device_id, request_id)).fetchone()
        if previous:
            if previous["cancelled"]:
                return jsonify(error="This SOS request was cancelled.", cancelled=True), 409
            return jsonify(alert=read_alert(previous["alert_id"]), duplicate=True, rate_limited=False)
        incident_id, own = find_group(source, device_id, lat, lon)
        burst = recent_count(device_id) >= BURST_LIMIT
        now = iso_time(utc_now())
        # Rate-limit new entries in the operator queue. Save every genuine
        # re-report and retain distinct locations as independent alerts.
        merged = source == "gps" and burst and own is not None
        if merged:
            alert_id = own["id"]
            db.execute(
                "UPDATE alerts SET report_count=report_count+1, verification='suspicious', updated_at=? WHERE id=?",
                (now, alert_id),
            )
        else:
            alert_id = str(uuid.uuid4())
            db.execute(
                """INSERT INTO alerts (id,latitude,longitude,timestamp,updated_at,status,priority,device_id,
                   verification,source,incident_id,report_count,label,delivery) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
                (alert_id, lat, lon, now, now, "pending", "high", device_id,
                 "suspicious" if burst and source == "gps" else "unverified", source,
                 incident_id or str(uuid.uuid4()), 1, label, "delivered" if source == "gps" else "pending"),
            )
        db.execute("INSERT INTO requests VALUES (?,?,?,?,0)", (device_id, request_id, alert_id, now))
    return jsonify(alert=read_alert(alert_id), duplicate=merged, rate_limited=source == "gps" and burst), 200 if merged else 201


@api.patch("/alerts/<alert_id>")
def update_alert(alert_id):
    data = body()
    allowed = {"status": ("pending", "active", "resolved"), "priority": PRIORITIES, "verification": VERIFICATIONS, "delivery": ("delivered",)}
    if not data or data.keys() - allowed.keys():
        raise BadRequest("Provide status, priority, verification, or delivery.")
    for key, value in data.items():
        choice(value, allowed[key], key)
    db = get_db()
    scope, parameters = visible()
    with db:
        db.execute("BEGIN IMMEDIATE")
        row = db.execute("SELECT * FROM alerts WHERE id=? AND " + scope, (alert_id, *parameters)).fetchone()
        if not row:
            raise NotFound("Alert not found.")
        if row["status"] == "cancelled":
            return jsonify(error="This alert has already been cancelled."), 409
        if "delivery" in data and row["source"] != "simulation":
            raise BadRequest("Only a simulation has a relay delivery stage.")
        # Field names come exclusively from the allowlist above.
        fields = ", ".join(key + "=?" for key in data)
        db.execute("UPDATE alerts SET " + fields + ", updated_at=? WHERE id=?", (*data.values(), iso_time(utc_now()), alert_id))
    return jsonify(alert=read_alert(alert_id))


@api.post("/requests/<request_id>/cancel")
def cancel_request(request_id):
    device_id = device()
    request_id = valid_uuid(request_id, "request_id")
    db = get_db()
    with db:
        db.execute("BEGIN IMMEDIATE")
        row = db.execute("SELECT * FROM requests WHERE device_id=? AND request_id=?", (device_id, request_id)).fetchone()
        now = iso_time(utc_now())
        if row is None:
            # The user may cancel while an interrupted first send is still in flight.
            db.execute("INSERT INTO requests VALUES (?,?,NULL,?,1)", (device_id, request_id, now))
        elif not row["cancelled"]:
            db.execute("UPDATE requests SET cancelled=1 WHERE device_id=? AND request_id=?", (device_id, request_id))
            remaining = db.execute("SELECT COUNT(*) FROM requests WHERE alert_id=? AND cancelled=0", (row["alert_id"],)).fetchone()[0]
            db.execute(
                """UPDATE alerts SET report_count=?, status=CASE WHEN ?=0 THEN 'cancelled' ELSE status END,
                   updated_at=? WHERE id=?""", (remaining, remaining, now, row["alert_id"])
            )
    return jsonify(cancelled=True)


@api.post("/alerts/<alert_id>/cancel")
def cancel_alert(alert_id):
    device_id = device()
    db = get_db()
    with db:
        db.execute("BEGIN IMMEDIATE")
        updated = db.execute(
            "UPDATE alerts SET status='cancelled', report_count=0, updated_at=? WHERE id=? AND device_id=?",
            (iso_time(utc_now()), alert_id, device_id),
        )
        if not updated.rowcount:
            raise NotFound("Alert not found for this device.")
        db.execute("UPDATE requests SET cancelled=1 WHERE device_id=? AND alert_id=?", (device_id, alert_id))
    return jsonify(alert=read_alert(alert_id))
