// Only the self-contained HTML build uses this in-memory training data.
// Reloading the page resets the exercise. No network, location or storage access.
const samples = [
  [
    "Mattancherry flood report",
    9.9582,
    76.2594,
    "active",
    "critical",
    "verified",
  ],
  [
    "Ernakulam evacuation request",
    9.9828,
    76.2859,
    "pending",
    "high",
    "unverified",
  ],
  [
    "Bolgatty repeated report",
    9.9899,
    76.267,
    "pending",
    "normal",
    "suspicious",
  ],
  ["Fort Kochi access road", 9.967, 76.2523, "resolved", "normal", "verified"],
];
const alerts = samples.map(
  ([label, latitude, longitude, status, priority, verification], i) => ({
    id: "DEMO-00" + (i + 1),
    label,
    latitude,
    longitude,
    status,
    priority,
    verification,
    device_id: "FIELD-0" + (i + 1),
    incident_id: "INC-00" + (i + 1),
    report_count: 1,
    source: "demo",
    delivery: "delivered",
    timestamp: new Date(Date.now() - i * 480000).toISOString(),
  }),
);
const nodes = [
  {
    id: "DEMO-N01",
    name: "Command centre",
    type: "command",
    latitude: 9.978,
    longitude: 76.2865,
  },
  {
    id: "DEMO-N02",
    name: "Bolgatty drone relay",
    type: "drone",
    latitude: 9.9905,
    longitude: 76.2681,
  },
].map((node) => ({ ...node, status: "online", source: "demo" }));

export async function api(path, { method = "GET", body } = {}) {
  const route = path.replace(/^\/+/, "");
  if (method === "GET") {
    if (route === "alerts") return { alerts: [...alerts] };
    if (route === "nodes") return { nodes };
    if (route === "stats") {
      const count = (status) =>
        alerts.filter((a) => a.status === status).length;
      return {
        total: alerts.length,
        active: count("active"),
        pending: count("pending"),
        resolved: count("resolved"),
        nodes: nodes.length,
        online_nodes: nodes.length,
        relay_online: true,
        suspicious: alerts.filter((a) => a.verification === "suspicious")
          .length,
      };
    }
  }
  if (method === "PATCH" && route.startsWith("alerts/")) {
    const alert = alerts.find((a) => a.id === route.slice(7));
    if (alert) {
      Object.assign(alert, body);
      return { alert };
    }
  }
  throw new Error("This action needs the running Flask platform.");
}
export async function createAlert(payload) {
  if (payload.source !== "simulation")
    throw new Error("Use a training scenario in this edition.");
  const existing = alerts.find((a) => a.id === payload.request_id);
  if (existing) return { alert: existing, duplicate: true };
  const alert = {
    ...payload,
    id: payload.request_id,
    device_id: "TRAINING-DEVICE",
    incident_id: payload.request_id,
    timestamp: new Date().toISOString(),
    priority: "high",
    status: "pending",
    verification: "unverified",
    report_count: 1,
    delivery: "pending",
  };
  alerts.unshift(alert);
  return { alert };
}
// The handset/outbox never runs in this edition.
export async function deviceRequest() {
  throw new Error("Start Flask for GPS test alerts.");
}
