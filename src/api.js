const CLIENT_KEY = "lifelink.device-key.v1";
const CREDENTIAL = "lifelink.device.v1";
let registration;

function credential() {
  try {
    return JSON.parse(localStorage.getItem(CREDENTIAL));
  } catch {
    return null;
  }
}

export async function api(path, options = {}) {
  const endpoint = "/api/" + path.replace(/^\/?api\//, "").replace(/^\/+/, "");
  const headers = new Headers(options.headers);
  const saved = credential();
  if (saved && endpoint !== "/api/devices" && !headers.has("X-Device-Token")) {
    headers.set("X-Device-Token", saved.device_token);
  }
  let body = options.body;
  if (body !== undefined && typeof body !== "string") {
    headers.set("Content-Type", "application/json");
    body = JSON.stringify(body);
  }

  // A missing response must never be presented as a delivered alert.
  const controller = new AbortController();
  const abort = () => controller.abort();
  const timer = setTimeout(abort, 12000);
  if (options.signal?.aborted) abort();
  options.signal?.addEventListener("abort", abort, { once: true });
  try {
    const response = await fetch(endpoint, {
      ...options,
      body,
      headers,
      signal: controller.signal,
      cache: "no-store",
    });
    const data = await response.json().catch(() => null);
    if (!response.ok || data === null) {
      const error = new Error(
        data?.error || "The test server did not confirm the request.",
      );
      error.status = response.status;
      error.data = data;
      throw error;
    }
    return data;
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener("abort", abort);
  }
}

export async function registerDevice(refresh = false) {
  const saved = credential();
  if (saved?.device_token && !refresh) return saved;
  if (registration) return registration;
  registration = (async () => {
    // Random per-browser identity. No fingerprint or hardware identifier is collected.
    let clientKey = localStorage.getItem(CLIENT_KEY);
    if (!clientKey) {
      clientKey = crypto.randomUUID();
      localStorage.setItem(CLIENT_KEY, clientKey);
    }
    const device = await api("/devices", {
      method: "POST",
      body: { client_key: clientKey },
    });
    localStorage.setItem(CREDENTIAL, JSON.stringify(device));
    return device;
  })();
  try {
    return await registration;
  } finally {
    registration = null;
  }
}

export async function deviceRequest(path, options) {
  const send = (device) =>
    api(path, {
      ...options,
      headers: { ...options.headers, "X-Device-Token": device.device_token },
    });
  try {
    return await send(await registerDevice());
  } catch (error) {
    // A reset development database can invalidate previously registered devices.
    if (error.status !== 401) throw error;
    return send(await registerDevice(true));
  }
}

export const createAlert = (payload) =>
  deviceRequest("/alerts", { method: "POST", body: payload });
