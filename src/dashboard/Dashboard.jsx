import React, { useState, useEffect } from "react";
import { api } from "../api";
const position = (lat, lon) => [
  ((lon + 180) / 360) * 2000,
  (1 -
    Math.asinh(Math.tan((Math.max(-85, Math.min(85, lat)) * Math.PI) / 180)) /
      Math.PI) *
    1000,
];
function MapView({ alerts, nodes, selected, select }) {
  const [zoom, setZoom] = useState(1);
  const [mapFailed, setMapFailed] = useState(false);
  const points = [...alerts, ...nodes].map((a) => ({
    ...a,
    p: position(a.latitude, a.longitude),
  }));
  if (!points.length) return <p>No positions available.</p>;
  const x = points.map((a) => a.p[0]),
    y = points.map((a) => a.p[1]);
  const width =
    (Math.max(
      0.3,
      Math.max(...x) - Math.min(...x),
      (Math.max(...y) - Math.min(...y)) * 2,
    ) *
      1.4) /
    zoom;
  const focus = points.find((p) => p.id === selected);
  const cx =
      zoom > 1 && focus ? focus.p[0] : (Math.max(...x) + Math.min(...x)) / 2,
    cy = zoom > 1 && focus ? focus.p[1] : (Math.max(...y) + Math.min(...y)) / 2;
  return (
    <>
      <svg
        className="map"
        aria-label="Alert and communication node positions"
        viewBox={[cx - width / 2, cy - width / 4, width, width / 2].join(" ")}
      >
        <image
          href={mapFailed ? "/maps/world.png" : "/maps/world.svg"}
          onError={() => setMapFailed(true)}
          width="2000"
          height="2000"
        />
        {points.map((a) => (
          <g
            key={a.id}
            onClick={() => select(a.id)}
            tabIndex="0"
            role="button"
            aria-label={a.label || a.name}
            onKeyDown={(e) => {
              if (e.key === "Enter") select(a.id);
            }}
          >
            <title>{a.label || a.name}</title>
            <circle
              cx={a.p[0]}
              cy={a.p[1]}
              r={width * (selected === a.id ? 0.015 : 0.009)}
              fill={a.type ? "#59d4aa" : "#ff8848"}
              stroke="#18232a"
              strokeWidth={width * 0.002}
            />
          </g>
        ))}
      </svg>
      <div className="buttons">
        <button onClick={() => setZoom((v) => Math.min(16, v * 2))}>
          Zoom in
        </button>
        <button onClick={() => setZoom((v) => Math.max(0.125, v / 2))}>
          Zoom out
        </button>
        <button onClick={() => setZoom(1)}>Fit all</button>
      </div>
      <small>Orange · SOS / Green · communication node</small>
    </>
  );
}
export default function Dashboard() {
  const [alerts, setAlerts] = useState([]),
    [nodes, setNodes] = useState([]),
    [stats, S] = useState({}),
    [id, select] = useState(""),
    [error, E] = useState(""),
    [status, filter] = useState(""),
    [priority, level] = useState(""),
    [review, R] = useState(false);
  async function load() {
    try {
      const [a, n, s] = await Promise.all([
        api("alerts"),
        api("nodes"),
        api("stats"),
      ]);
      setAlerts(a.alerts);
      setNodes(n.nodes);
      S(s);
      E("");
    } catch (e) {
      E(e.message);
    }
  }
  useEffect(() => {
    load();
    const i = setInterval(load, 4000);
    return () => clearInterval(i);
  }, []);
  const rows = alerts.filter(
    (a) =>
      (!status || a.status === status) &&
      (!priority || a.priority === priority) &&
      (!review || a.verification === "suspicious"),
  );
  const current = [...rows, ...nodes].find((a) => a.id === id) || rows[0];
  async function update(body) {
    try {
      await api("alerts/" + current.id, { method: "PATCH", body });
      await load();
    } catch (e) {
      E(e.message);
    }
  }
  return (
    <main>
      <div className="heading">
        <small>OPERATIONS / DEMO CONSOLE</small>
        <h1>Rescue command centre</h1>
        <p>
          Review alerts and relay availability. Sample incidents carry the DEMO
          label.
        </p>
      </div>
      <div className="metrics">
        {[
          ["Total SOS", stats.total],
          ["Active", stats.active],
          ["Resolved", stats.resolved],
          ["Pending", stats.pending],
          ["Nodes", stats.nodes],
          [
            "Demo relay",
            stats.relay_online == null
              ? null
              : stats.relay_online
                ? "Online"
                : "Offline",
          ],
        ].map(([k, v]) => (
          <div key={k}>
            {k}
            <strong>{v ?? "—"}</strong>
          </div>
        ))}
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="split">
        <section className="panel">
          <h2>Operations map</h2>
          <MapView
            alerts={rows}
            nodes={nodes}
            selected={current?.id}
            select={select}
          />
        </section>
        <section className="panel">
          <h2>Selected report</h2>
          {current ? (
            <>
              <small>{current.source.toUpperCase()} DATA</small>
              <h3>{current.label || current.name}</h3>
              <p>
                {current.latitude.toFixed(5)}, {current.longitude.toFixed(5)}
                <br />
                {current.status} · {current.verification || current.type}
              </p>
              {!current.type && (
                <>
                  <p>
                    Incident {current.incident_id.slice(0, 8)} ·{" "}
                    {current.report_count} report(s)
                    <br />
                    Delivery · {current.delivery}
                  </p>
                  <div className="buttons">
                    {[
                      ["Resolve", { status: "resolved" }],
                      ["Verify", { verification: "verified" }],
                      ["Mark suspicious", { verification: "suspicious" }],
                    ].map(([t, b]) => (
                      <button
                        key={t}
                        disabled={current.status === "cancelled"}
                        onClick={() => update(b)}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </>
          ) : (
            <p>Select an alert or node.</p>
          )}
        </section>
      </div>
      <section className="panel" style={{ marginTop: 16 }}>
        <h2>Emergency alerts</h2>
        <div className="buttons">
          <select
            aria-label="Filter by status"
            value={status}
            onChange={(e) => filter(e.target.value)}
          >
            {["", "pending", "active", "resolved", "cancelled"].map((x) => (
              <option key={x} value={x}>
                {x || "All statuses"}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by priority"
            value={priority}
            onChange={(e) => level(e.target.value)}
          >
            {["", "critical", "high", "normal"].map((x) => (
              <option key={x} value={x}>
                {x || "All priorities"}
              </option>
            ))}
          </select>
          <button
            aria-pressed={review}
            className={review ? "chosen" : ""}
            onClick={() => R(!review)}
          >
            Suspicious review ({stats.suspicious ?? 0})
          </button>
        </div>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                {[
                  "SOS ID / source",
                  "GPS coordinates",
                  "Registered",
                  "Status",
                  "Priority",
                  "Device",
                  "Verification",
                ].map((c) => (
                  <th key={c}>{c}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((a) => (
                <tr key={a.id}>
                  <td>
                    <button title={a.id} onClick={() => select(a.id)}>
                      {a.id.slice(0, 8)} · {a.source.toUpperCase()}
                    </button>
                  </td>
                  <td>
                    {a.latitude.toFixed(5)}, {a.longitude.toFixed(5)}
                  </td>
                  <td>{new Date(a.timestamp).toLocaleString()}</td>
                  <td>{a.status}</td>
                  <td>{a.priority}</td>
                  <td title={a.device_id}>{a.device_id.slice(0, 12)}</td>
                  <td>{a.verification}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!rows.length && <p>No matching alerts.</p>}
        </div>
      </section>
    </main>
  );
}
