import React, { useEffect, useRef, useState } from "react";
import {
  Activity,
  BatteryFull,
  Check,
  CircleAlert,
  Clock3,
  Crosshair,
  Fingerprint,
  LayoutDashboard,
  LoaderCircle,
  MapPin,
  Radio,
  RotateCw,
  Satellite,
  ShieldCheck,
  Signal,
  Smartphone,
  Square,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import { api } from "../api.js";
import {
  flushOutbox,
  lastReceipt,
  OUTBOX_CHANGED,
  outboxItems,
  queueCancellation,
  queueGps,
} from "./outbox.js";
import "./sos.css";

const gpsErrors = {
  1: "Location access was denied. Allow location in your browser’s site settings and tap SOS again.",
  2: "Your device could not find its location. Check location services and try again.",
  3: "The location request timed out. Move to a place with a clearer GPS signal and try again.",
};
const formatTime = (value) =>
  new Date(value).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
const coordinate = (value) =>
  typeof value === "number" ? value.toFixed(6) + "°" : "—";

function StageRow({ icon: Icon, title, detail, state }) {
  return (
    <li className={"sos-step " + state}>
      <span className="sos-step-icon">
        <Icon size={18} />
      </span>
      <div>
        <strong>{title}</strong>
        <p>{detail}</p>
      </div>
      {state === "done" && <Check size={17} aria-label="Complete" />}
      {state === "working" && (
        <LoaderCircle size={17} className="sos-spin" aria-label="In progress" />
      )}
    </li>
  );
}

export default function Sos({ navigate }) {
  const [items, setItems] = useState(outboxItems);
  const [receipt, setReceipt] = useState(lastReceipt);
  const [focus, setFocus] = useState(null);
  const [locating, setLocating] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [connection, setConnection] = useState("checking");
  const [time, setTime] = useState(Date.now());
  const gpsRun = useRef(0);
  const alive = useRef(true);

  function refresh() {
    setItems(outboxItems());
    setReceipt(lastReceipt());
  }

  useEffect(() => {
    alive.current = true;
    const check = async () => {
      if (!navigator.onLine) {
        setConnection("offline");
        return;
      }
      try {
        await api("/health");
        if (alive.current) setConnection("online");
      } catch {
        if (alive.current) setConnection("offline");
      }
    };
    const tick = () => {
      setTime(Date.now());
      void check();
    };
    void check();
    const timer = setInterval(tick, 15000);
    window.addEventListener(OUTBOX_CHANGED, refresh);
    window.addEventListener("online", check);
    window.addEventListener("offline", check);
    return () => {
      // Leaving before location permission is granted abandons this tap.
      alive.current = false;
      gpsRun.current += 1;
      clearInterval(timer);
      window.removeEventListener(OUTBOX_CHANGED, refresh);
      window.removeEventListener("online", check);
      window.removeEventListener("offline", check);
    };
  }, []);

  const focusedId = focus || items[0]?.id || receipt?.id;
  const pending = items.find((item) => item.id === focusedId);
  const acknowledged =
    receipt?.id === focusedId && !pending && !locating ? receipt : null;
  const sent = acknowledged?.state === "sent";
  const cancelled = acknowledged?.state === "cancelled";
  const gps = (!locating && (pending?.payload || acknowledged?.alert)) || {};
  const hasGps = typeof gps.latitude === "number";
  const canCancel =
    locating || (focusedId && (pending?.kind === "send" || sent));
  const busy = sending || locating;

  async function transmit(retryBlocked = false) {
    setSending(true);
    try {
      await flushOutbox(retryBlocked);
      // Include a report queued while a different request was being transmitted.
      if (alive.current) refresh();
    } finally {
      if (alive.current) setSending(false);
    }
  }

  function sendSos() {
    if (busy) return;
    setError("");
    setNotice("");
    if (!navigator.geolocation) {
      setError(
        "GPS is unavailable here. Open LIFE-LINK on HTTPS or localhost in a browser with location services.",
      );
      return;
    }
    setLocating(true);
    const run = ++gpsRun.current;
    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (!alive.current || run !== gpsRun.current) return;
        setLocating(false);
        const { latitude, longitude } = position.coords;
        if (
          !Number.isFinite(latitude) ||
          !Number.isFinite(longitude) ||
          Math.abs(latitude) > 90 ||
          Math.abs(longitude) > 180
        ) {
          setError(
            "The device returned an invalid location. Try acquiring GPS again.",
          );
          return;
        }
        try {
          const entry = queueGps({ latitude, longitude });
          setFocus(entry.id);
          void transmit();
        } catch {
          setError(
            "This browser could not save the alert. Enable browser storage and retry on HTTPS or localhost.",
          );
        }
      },
      (gpsError) => {
        if (!alive.current || run !== gpsRun.current) return;
        setLocating(false);
        setError(
          gpsErrors[gpsError.code] ||
            "GPS is unavailable. Check location services and try again.",
        );
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 },
    );
  }

  function cancel(id) {
    setError("");
    setNotice("");
    if (locating && !id) {
      gpsRun.current += 1;
      setLocating(false);
      setNotice("Location request cancelled. No SOS was created.");
      return;
    }
    try {
      queueCancellation(id || focusedId);
      setFocus(id || focusedId);
      void transmit();
    } catch {
      setError(
        "The cancellation could not be saved. Enable browser storage and retry.",
      );
    }
  }

  let headline = "Ready for SOS";
  let message =
    "Tap the handset button to share your location with the LIFE-LINK test dashboard.";
  if (sent) {
    headline = "Test SOS registered";
    message = acknowledged.rate_limited
      ? "Your repeat report was recorded and flagged for operator review."
      : acknowledged.duplicate
        ? "The server confirmed this report within an existing incident."
        : "The command dashboard has received your test alert.";
  }
  if (cancelled) {
    headline = "Test SOS cancelled";
    message = "The test server confirmed your cancellation.";
  }
  if (pending?.kind === "send") {
    headline = sending ? "Transmitting SOS" : "Awaiting transmission";
    message = pending.blocked
      ? pending.error
      : "Your coordinates are saved on this device until the test server confirms receipt.";
  }
  if (pending?.kind === "cancel") {
    headline = "Cancellation queued";
    message =
      "Your cancellation will be confirmed when the test server is reachable.";
  }
  if (locating) {
    headline = "Acquiring GPS";
    message =
      "Allow location access in the browser prompt to capture this device’s current position.";
  }
  if (error) {
    headline = "Action required";
    message = error;
  }
  if (notice) {
    headline = "Request cancelled";
    message = notice;
  }

  const gpsText = hasGps
    ? "Position captured"
    : locating
      ? "Requesting permission"
      : "Awaiting SOS";
  const connectionText =
    connection === "online"
      ? "Connected"
      : connection === "offline"
        ? "Unavailable"
        : "Checking";
  return (
    <div className="sos-page">
      <header className="sos-heading">
        <div className="sos-kicker">
          <Radio size={15} /> FIELD COMMUNICATIONS
        </div>
        <h1>
          One-tap SOS<span>.</span>
        </h1>
        <p>
          Send a location-based test alert from this device to the rescue
          command dashboard.
        </p>
      </header>

      <div className="sos-layout">
        <section className="sos-field" aria-label="Interactive SOS handset">
          <div className="sos-field-top">
            <span>
              <Smartphone size={15} /> SOS HANDSET
            </span>
            <span className="sos-test-tag">TEST MODE</span>
          </div>
          <div className="sos-scanner" aria-hidden="true" />
          <div className="sos-phone">
            <div className="sos-phone-top">
              <time>{formatTime(time)}</time>
              <i />
              <span>
                <Signal size={11} />
                <BatteryFull size={16} />
              </span>
            </div>
            <div className="sos-phone-brand">
              <Activity size={19} /> LIFE-LINK
            </div>
            <div className="sos-phone-caption">Emergency terminal</div>
            <div className="sos-ring">
              <button
                className="sos-trigger"
                onClick={sendSos}
                disabled={busy}
                aria-label="Send test SOS"
              >
                {busy ? (
                  <LoaderCircle size={24} className="sos-spin" />
                ) : (
                  <Radio size={25} />
                )}
                <b>SOS</b>
                <small>
                  {locating
                    ? "ACQUIRING GPS"
                    : sending
                      ? "SENDING"
                      : "TAP TO SEND"}
                </small>
              </button>
            </div>
            <div className="sos-phone-readout">
              <Satellite size={17} />
              <div>
                <span>GPS RECEIVER</span>
                <strong>{gpsText}</strong>
              </div>
            </div>
            <div className="sos-phone-bottom">
              <span className="sos-indicator" />
              <small>Test system only</small>
            </div>
            <div className="sos-home-bar" aria-hidden="true" />
          </div>
        </section>

        <div className="sos-console">
          <section className="sos-card">
            <div className="sos-card-header">
              <div>
                <Activity size={19} />
                <h2>Transmission status</h2>
              </div>
              <span className={"sos-link " + connection}>
                <i />
                {connectionText}
              </span>
            </div>
            <div
              className={"sos-message" + (error ? " sos-error" : "")}
              role="status"
              aria-live="polite"
            >
              <div className="sos-message-title">
                {sent && !error && !locating ? (
                  <ShieldCheck size={20} />
                ) : error ? (
                  <CircleAlert size={20} />
                ) : (
                  <Radio size={20} />
                )}
                <strong>{headline}</strong>
              </div>
              <p>{message}</p>
            </div>
            <ol className="sos-steps">
              <StageRow
                icon={Crosshair}
                title="Acquire GPS"
                detail={gpsText}
                state={locating ? "working" : hasGps ? "done" : ""}
              />
              <StageRow
                icon={Fingerprint}
                title="Register test alert"
                detail={
                  sent
                    ? "Server receipt confirmed"
                    : pending
                      ? "Saved in device outbox"
                      : "Waiting for location"
                }
                state={sent ? "done" : sending ? "working" : ""}
              />
              <StageRow
                icon={LayoutDashboard}
                title="Update dashboard"
                detail={
                  sent
                    ? "Available to the demo operator"
                    : "Waiting for transmission"
                }
                state={sent ? "done" : ""}
              />
            </ol>
            <dl className="sos-coords">
              <div>
                <dt>LATITUDE</dt>
                <dd>{coordinate(gps.latitude)}</dd>
              </div>
              <div>
                <dt>LONGITUDE</dt>
                <dd>{coordinate(gps.longitude)}</dd>
              </div>
            </dl>
            {sent && (
              <div className="sos-receipt">
                <div>
                  <MapPin size={14} /> SOS ID{" "}
                  <code>{acknowledged.alert.id}</code>
                </div>
                <div>
                  <Clock3 size={14} /> Registered{" "}
                  <time>
                    {new Date(acknowledged.alert.timestamp).toLocaleString()}
                  </time>
                </div>
              </div>
            )}
            <div className="sos-actions">
              <button onClick={() => navigate("dashboard")}>
                <LayoutDashboard size={16} /> Open dashboard
              </button>
              {canCancel && (
                <button
                  className="sos-cancel"
                  onClick={() => cancel(locating ? undefined : focusedId)}
                >
                  <Square size={13} /> Cancel {locating ? "request" : "SOS"}
                </button>
              )}
            </div>
          </section>
          {items.length > 0 && (
            <section className="sos-card sos-outbox">
              <div className="sos-card-header">
                <div>
                  <WifiOff size={17} />
                  <h2>Device outbox</h2>
                </div>
                <button
                  disabled={
                    sending || (connection === "offline" && !navigator.onLine)
                  }
                  onClick={() => void transmit(true)}
                >
                  <RotateCw size={14} /> Retry
                </button>
              </div>
              <ul>
                {items.map((item) => (
                  <li key={item.id}>
                    <div>
                      <strong>
                        {item.kind === "cancel"
                          ? "Cancellation"
                          : "GPS test SOS"}
                      </strong>
                      <small>
                        {formatTime(item.time)} ·{" "}
                        {item.blocked
                          ? "Needs attention"
                          : "Awaiting confirmation"}
                      </small>
                    </div>
                    {item.kind === "send" && (
                      <button
                        onClick={() => cancel(item.id)}
                        aria-label={"Cancel queued SOS " + item.id}
                      >
                        <X size={16} />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
          <aside className="sos-disclosure">
            <ShieldCheck size={20} />
            <p>
              <strong>Prototype test system</strong>Location is requested only
              after you tap SOS. This demo registers alerts in LIFE-LINK and
              does not contact real emergency services.
            </p>
          </aside>
        </div>
      </div>
    </div>
  );
}
