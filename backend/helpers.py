"""Validation, request authorization and incident grouping."""
from datetime import timedelta
from hashlib import sha256
import hmac
import math
import uuid

from flask import current_app, request
from werkzeug.exceptions import BadRequest, Unauthorized

from database import get_db, iso_time, utc_now

BURST_LIMIT = 3
BURST_SECONDS = 60
INCIDENT_MINUTES = 30
INCIDENT_METERS = 200


def body():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        raise BadRequest("Send a JSON object with Content-Type application/json.")
    return data


def valid_uuid(value, name):
    try:
        return str(uuid.UUID(value))
    except (ValueError, TypeError, AttributeError):
        raise BadRequest(f"{name} must be a UUID.") from None


def coordinates(data):
    values = []
    for key, limit in (("latitude", 90), ("longitude", 180)):
        number = data.get(key)
        if type(number) not in (int, float) or not -limit <= number <= limit:
            raise BadRequest(f"{key} must be a finite number between {-limit} and {limit}.")
        values.append(float(number))
    return tuple(values)


def choice(value, options, name):
    if value not in options:
        raise BadRequest(f"{name} must be one of {', '.join(options)}.")
    return value


def short_text(value, name):
    if not isinstance(value, str) or not 0 < len(value.strip()) <= 100:
        raise BadRequest(f"{name} must contain 1 to 100 characters.")
    return value.strip()


def digest(value):
    return sha256(value.encode()).hexdigest()


def device(required=True):
    token = request.headers.get("X-Device-Token", "")
    row = get_db().execute("SELECT id FROM devices WHERE token_hash=?", (digest(token),)).fetchone() if token else None
    if required and row is None:
        raise Unauthorized("Register this browser as a demo device first.")
    return row["id"] if row else ""


def visible():
    # A shared demonstration may show sample coordinates. Actual browser GPS
    # belongs to the originating device or a separately authorized operator.
    supplied = request.headers.get("X-Operator-Token", "")
    configured = current_app.config["OPERATOR_TOKEN"]
    if configured and hmac.compare_digest(supplied.encode(), configured.encode()):
        return "1=1", ()
    return "(source != 'gps' OR device_id = ?)", (device(required=False),)


def recent_count(device_id):
    cutoff = iso_time(utc_now() - timedelta(seconds=BURST_SECONDS))
    return get_db().execute(
        "SELECT COUNT(*) FROM requests WHERE device_id=? AND timestamp>=? AND alert_id IS NOT NULL",
        (device_id, cutoff),
    ).fetchone()[0]


def nearby(first_lat, first_lon, second_lat, second_lon):
    lat1, lat2 = math.radians(first_lat), math.radians(second_lat)
    dx = math.radians(second_lon - first_lon)
    hav = math.sin((lat2 - lat1) / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(dx / 2) ** 2
    return 2 * 6371000 * math.asin(math.sqrt(min(1, hav))) <= INCIDENT_METERS


def find_group(source, device_id, lat, lon):
    cutoff = iso_time(utc_now() - timedelta(minutes=INCIDENT_MINUTES))
    rows = get_db().execute(
        """SELECT * FROM alerts WHERE source=? AND status IN ('pending','active')
           AND updated_at>=? AND latitude BETWEEN ? AND ? ORDER BY updated_at DESC""",
        (source, cutoff, lat - 0.002, lat + 0.002),
    )
    incident, own = None, None
    for row in rows:
        if nearby(lat, lon, row["latitude"], row["longitude"]):
            incident = incident or row["incident_id"]
            if row["device_id"] == device_id:
                own = row
                break
    return incident, own
