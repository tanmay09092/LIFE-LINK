import { createAlert, deviceRequest } from "../api.js";

const SEND = "lifelink.outbox.send.";
const CANCEL = "lifelink.outbox.cancel.";
const RECEIPT = "lifelink.last-receipt.v1";
export const OUTBOX_CHANGED = "lifelink:outbox";
let running;

function signal() {
  window.dispatchEvent(new Event(OUTBOX_CHANGED));
}

function entries(prefix) {
  return Object.keys(localStorage)
    .filter((key) => key.startsWith(prefix))
    .map((key) => JSON.parse(localStorage.getItem(key)))
    .filter(Boolean);
}

export function outboxItems() {
  try {
    const cancellations = entries(CANCEL);
    const ids = new Set(cancellations.map((item) => item.id));
    const sends = entries(SEND).filter((item) => !ids.has(item.id));
    return [...cancellations, ...sends].sort((a, b) => b.time - a.time);
  } catch {
    return [];
  }
}

export function lastReceipt() {
  try {
    return JSON.parse(sessionStorage.getItem(RECEIPT));
  } catch {
    return null;
  }
}

function saveReceipt(receipt) {
  try {
    sessionStorage.setItem(RECEIPT, JSON.stringify(receipt));
  } catch {
    // Delivery is still complete when browser session storage is unavailable.
  }
}

export function queueGps(coordinates) {
  const id = crypto.randomUUID();
  const payload = {
    request_id: id,
    latitude: coordinates.latitude,
    longitude: coordinates.longitude,
    source: "gps",
    label: "GPS test SOS",
  };
  const entry = { id, payload, time: Date.now(), kind: "send" };
  // Save before any network call so reloading or losing a response cannot lose this SOS.
  localStorage.setItem(SEND + id, JSON.stringify(entry));
  signal();
  return entry;
}

export function queueCancellation(id) {
  const entry = { id, time: Date.now(), kind: "cancel" };
  // Separate keys prevent a late sender from overwriting a pending cancellation.
  localStorage.setItem(CANCEL + id, JSON.stringify(entry));
  localStorage.removeItem(SEND + id);
  signal();
  return entry;
}

async function processItem(entry, allowBlocked) {
  const cancelling = entry.kind === "cancel";
  const key = (cancelling ? CANCEL : SEND) + entry.id;
  if (!localStorage.getItem(key) || (entry.blocked && !allowBlocked)) return;
  try {
    if (cancelling) {
      await deviceRequest("/requests/" + entry.id + "/cancel", {
        method: "POST",
        body: {},
      });
      if (localStorage.getItem(key)) {
        saveReceipt({ id: entry.id, state: "cancelled", time: Date.now() });
      }
    } else {
      const result = await createAlert(entry.payload);
      // A cancellation could have been requested while waiting for the server.
      if (
        localStorage.getItem(key) &&
        !localStorage.getItem(CANCEL + entry.id)
      ) {
        saveReceipt({
          id: entry.id,
          state: "sent",
          time: Date.now(),
          ...result,
        });
      }
    }
    localStorage.removeItem(key);
  } catch (error) {
    if (error.data?.cancelled) {
      saveReceipt({ id: entry.id, state: "cancelled", time: Date.now() });
      localStorage.removeItem(key);
    } else if (localStorage.getItem(key)) {
      const blocked =
        error.status >= 400 && error.status < 500 && error.status !== 429;
      localStorage.setItem(
        key,
        JSON.stringify({
          ...entry,
          blocked,
          error: blocked ? error.message : "Awaiting server confirmation.",
        }),
      );
    }
  }
  signal();
}

export function flushOutbox(allowBlocked = false) {
  if (running) return running;
  if (!navigator.onLine) return Promise.resolve();
  running = (async () => {
    for (const entry of outboxItems()) await processItem(entry, allowBlocked);
  })().finally(() => {
    running = null;
  });
  return running;
}

export function startOutbox() {
  const retry = () => {
    void flushOutbox();
  };
  const storage = (event) => {
    if (event.key?.startsWith("lifelink.outbox.")) signal();
  };
  retry();
  const timer = setInterval(retry, 15000);
  window.addEventListener("online", retry);
  window.addEventListener("storage", storage);
  return () => {
    clearInterval(timer);
    window.removeEventListener("online", retry);
    window.removeEventListener("storage", storage);
  };
}
