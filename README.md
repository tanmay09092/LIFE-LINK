# LIFE-LINK

[![Visit LIFE-LINK Platform](docs/visit-life-link.png)](https://incandescent-cuchufli-623d8a.netlify.app)

**[Open the live training demo](https://incandescent-cuchufli-623d8a.netlify.app)** · [Local setup and platform guide](docs/PLATFORM.md) · [Download the website shortcut](https://github.com/tanmay09092/LIFE-LINK/releases/tag/v1.0.0)

LIFE-LINK is an emergency communication prototype that lets you follow a distress report from a person requesting help to a rescue operator reviewing its location. The hosted training demo runs in your browser. The full local platform uses React, Flask and SQLite to register and review GPS-based test alerts.

## What you can explore

- **Rescue simulation.** Choose a flood, earthquake or network outage. Trigger a training SOS, locate the resident, launch a quadcopter and relay the alert to the command centre.
- **Drone lab.** Rotate the Three.js aircraft, switch to an exploded view and select one of ten assemblies to learn its purpose.
- **Command centre.** Select map markers, filter alerts by status or priority, verify reports and resolve incidents.
- **GPS test handset.** In the full local platform, grant location permission to register a test SOS. A local queue holds unsent reports for retry when the server becomes reachable.

All flights and relay transmissions are simulated. Test alerts stay within LIFE-LINK.

<!-- GENERATED SOURCE LISTINGS -->

## Source code

<details><summary>index.html</summary>

[Open file](index.html)

~~~~html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <meta name="theme-color" content="#0a1118" />
    <title>LIFE-LINK | Emergency Response Platform</title>
  </head>
  <body style="margin: 0; background: #0a1118">
    <div id="root" style="color: #d6e0e7">
      <p>
        Opening LIFE-LINK…
        <a style="color: #ffab81" href="./docs/index.html"
          >Open the self-contained demo</a
        >
      </p>
    </div>
    <script>
      // A downloaded project can launch the bundled demo without a development server.
      if (location.protocol === "file:")
        location.replace(
          new URL("./docs/index.html" + location.hash, location.href),
        );
    </script>
    <script type="module" src="/src/main.jsx"></script>
  </body>
</html>
~~~~

</details>

<details><summary>package.json</summary>

[Open file](package.json)

~~~~json
{
  "name": "life-link",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "vite --host 0.0.0.0 --port 3000",
    "build": "vite build",
    "preview": "vite preview --host 0.0.0.0 --port 3000",
    "build:demo": "node scripts/build-demo.mjs"
  },
  "dependencies": {
    "@fontsource/barlow-condensed": "^5.2.8",
    "@fontsource/ibm-plex-mono": "^5.2.8",
    "@fontsource/inter": "^5.2.8",
    "@react-three/drei": "^10.7.0",
    "@react-three/fiber": "^9.3.0",
    "lucide-react": "^0.542.0",
    "react": "^19.1.1",
    "react-dom": "^19.1.1",
    "three": "^0.180.0"
  },
  "devDependencies": {
    "@tailwindcss/vite": "^4.1.13",
    "@vitejs/plugin-react": "^5.0.2",
    "tailwindcss": "^4.1.13",
    "vite": "^7.1.4"
  }
}
~~~~

</details>

<details><summary>vite.config.js</summary>

[Open file](vite.config.js)

~~~~javascript
import { defineConfig } from "vite";
import { readFile } from "node:fs/promises";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";

const proxy = { "/api": "http://127.0.0.1:5050" };
export default defineConfig({
  plugins: [
    react(),
    tailwind(),
    {
      name: "include-downloadable-demo",
      apply: "build",
      async generateBundle(options) {
        if (options.format === "iife") return;
        this.emitFile({
          type: "asset",
          fileName: "docs/index.html",
          source: await readFile(new URL("./docs/index.html", import.meta.url)),
        });
      },
    },
  ],
  server: { host: "0.0.0.0", port: 3000, proxy, allowedHosts: true },
  preview: { host: "0.0.0.0", port: 3000, proxy, allowedHosts: true },
});
~~~~

</details>

<details><summary>backend/requirements.txt</summary>

[Open file](backend/requirements.txt)

~~~~text
Flask>=3.1.1,<4
~~~~

</details>

<details><summary>src/api.js</summary>

[Open file](src/api.js)

~~~~javascript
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
~~~~

</details>

<details><summary>src/dashboard/Dashboard.jsx</summary>

[Open file](src/dashboard/Dashboard.jsx)

~~~~jsx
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
~~~~

</details>

<details><summary>src/drone/Drone.jsx</summary>

[Open file](src/drone/Drone.jsx)

~~~~jsx
import React, { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { MathUtils } from "three";
import { getDroneGeometry } from "./modelGeometry";

// The landscape uses the same complete aircraft as the inspection workbench.
// origin = center of body, Y = up, +Z = forward; the skids rest at Y = -0.87.
export default function Drone({
  spinning = false,
  exploded = false,
  selected,
  onSelect,
  ...props
}) {
  const assemblies = useMemo(getDroneGeometry, []);
  const groups = useRef([]);
  const spread = useRef(exploded ? 1 : 0);
  useFrame((_, delta) => {
    spread.current = MathUtils.damp(
      spread.current,
      exploded ? 1 : 0,
      6,
      Math.min(delta, 0.08),
    );
    assemblies.forEach((assembly, i) => {
      const object = groups.current[i];
      if (!object) return;
      const [x, y, z] = assembly.origin;
      const [dx, dy, dz] = assembly.offset;
      object.position.set(
        x + dx * spread.current,
        y + dy * spread.current,
        z + dz * spread.current,
      );
      if (spinning && assembly.spin) {
        object.rotation.y += assembly.spin * Math.min(delta, 0.08) * 29;
      }
    });
  });

  return (
    <group {...props} dispose={null}>
      {assemblies.map((assembly, index) => (
        <group
          key={index}
          ref={(node) => {
            groups.current[index] = node;
          }}
          position={assembly.origin}
          rotation={[0, assembly.spin ? assembly.spin * 0.58 : 0, 0]}
          onClick={
            onSelect
              ? (event) => {
                  // Orbit drags can end over another part. Only a click selects it.
                  if (event.delta > 4) return;
                  event.stopPropagation();
                  onSelect(assembly.id);
                }
              : undefined
          }
        >
          {assembly.surfaces.map((surface) => (
            <mesh
              key={surface.finish}
              castShadow
              receiveShadow
              geometry={surface.geometry}
              material={
                selected === assembly.id ? surface.highlighted : surface.normal
              }
            />
          ))}
        </group>
      ))}
    </group>
  );
}
~~~~

</details>

<details><summary>src/drone/DroneLab.jsx</summary>

[Open file](src/drone/DroneLab.jsx)

~~~~jsx
import React, { Component, Suspense, useEffect, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import {
  Box,
  Layers3,
  ScanLine,
  Orbit,
  RotateCcw,
  MousePointer2,
  Plus,
  Minus,
  Fan,
  Radio,
  BatteryCharging,
  Camera,
  Navigation,
  Cpu,
  GitFork,
  CircleDot,
  Lightbulb,
  Component as ComponentIcon,
  Move3D,
  Play,
  Pause,
  Focus,
  ChevronDown,
} from "lucide-react";
import Drone from "./Drone";
import "./drone.css";

const parts = [
  {
    id: "body",
    title: "Main body",
    icon: Box,
    section: "Airframe",
    detail:
      "The central shell protects the aircraft’s electronics and holds the flight assemblies together.",
  },
  {
    id: "arms",
    title: "Support arms",
    icon: GitFork,
    section: "Airframe",
    detail:
      "Four rigid arms place the motors around the body and keep the propellers clear of the central shell.",
  },
  {
    id: "motors",
    title: "Four motors",
    icon: Cpu,
    section: "Propulsion",
    detail:
      "Each rotor has its own motor. Together they drive the four propellers during simulated flight.",
  },
  {
    id: "propellers",
    title: "Propellers",
    icon: Fan,
    section: "Propulsion",
    detail:
      "The paired blades create lift. Turn on rotor motion to see the alternating directions of rotation.",
  },
  {
    id: "gear",
    title: "Landing gear",
    icon: Move3D,
    section: "Airframe",
    detail:
      "Two skids support the aircraft on the ground and keep the underside camera clear of the landing surface.",
  },
  {
    id: "relay",
    title: "Relay module",
    icon: Radio,
    section: "Communications",
    detail:
      "The rear antenna assembly represents the planned communication relay between a distress device and a ground node.",
  },
  {
    id: "gps",
    title: "GPS module",
    icon: Navigation,
    section: "Navigation",
    detail:
      "The upper receiver represents aircraft positioning. In the demonstration, the aircraft follows coordinates within the virtual scene.",
  },
  {
    id: "camera",
    title: "Camera / sensor",
    icon: Camera,
    section: "Observation",
    detail:
      "The camera sits on a gimbal beneath the nose, where it can survey the affected area during a rescue mission.",
  },
  {
    id: "battery",
    title: "Battery pack",
    icon: BatteryCharging,
    section: "Power",
    detail:
      "The removable rear compartment represents power storage for the motors, flight electronics and relay.",
  },
  {
    id: "lights",
    title: "Status lights",
    icon: Lightbulb,
    section: "Indication",
    detail:
      "Colored indicators beneath the motor housings help identify the aircraft’s orientation in the 3D scene.",
  },
];
const viewDirections = {
  Perspective: [4.3, 3.0, 5.5],
  Front: [0.0, 1.1, 7.5],
  Side: [7.5, 1.1, 0.0],
  Top: [0.001, 7.5, 0.01],
};

function StudioLight() {
  const { gl, scene } = useThree();
  useEffect(() => {
    const studio = new RoomEnvironment();
    const generator = new THREE.PMREMGenerator(gl);
    const map = generator.fromScene(studio, 0.025);
    const previous = scene.environment;
    scene.environment = map.texture;
    scene.environmentIntensity = 0.76;
    studio.dispose();
    generator.dispose();
    return () => {
      scene.environment = previous;
      map.dispose();
    };
  }, [gl, scene]);
  return null;
}

function CameraRig({ command, exploded }) {
  const ref = useRef();
  const animation = useRef();
  const { camera } = useThree();
  const distanceFactor = exploded ? 1.36 : 1;
  const lastCommand = useRef(null);

  useEffect(() => {
    if (!ref.current) return;
    const pivot = ref.current.target.clone();
    const direction = camera.position.clone().sub(pivot);
    const previous = lastCommand.current;
    const newCommand = command !== previous;
    lastCommand.current = command;
    let destination;
    if (newCommand && (command.type === "in" || command.type === "out")) {
      const length = THREE.MathUtils.clamp(
        direction.length() * (command.type === "in" ? 0.8 : 1.25),
        3.1,
        15,
      );
      destination = pivot.clone().add(direction.setLength(length));
    } else if (newCommand) {
      destination = new THREE.Vector3(
        ...viewDirections[command.angle || "Perspective"],
      ).multiplyScalar(distanceFactor);
      destination.add(pivot);
    } else {
      destination = direction.setLength(7.6 * distanceFactor).add(pivot);
    }
    animation.current = destination;
  }, [command, distanceFactor, camera]);

  useFrame((_, delta) => {
    if (!animation.current) return;
    camera.position.lerp(
      animation.current,
      1 - Math.exp(-8 * Math.min(0.1, delta)),
    );
    if (camera.position.distanceTo(animation.current) < 0.015) {
      camera.position.copy(animation.current);
      animation.current = undefined;
    }
    ref.current?.update();
  }, -1);
  return (
    <OrbitControls
      ref={ref}
      makeDefault
      enablePan={false}
      minDistance={3.1}
      maxDistance={15}
      maxPolarAngle={Math.PI * 0.85}
      target={[0, 0, 0]}
      onStart={() => {
        animation.current = undefined;
      }}
    />
  );
}

function InspectionScene({ selected, onSelect, spinning, exploded, command }) {
  return (
    <>
      <color attach="background" args={["#15202b"]} />
      <fog attach="fog" args={["#15202b", 7.8, 18]} />
      <StudioLight />
      <ambientLight intensity={1.05} />
      <directionalLight position={[2, 6, 5]} intensity={2.45} color="#f4f5ef" />
      <directionalLight
        position={[-4, 2, -3]}
        intensity={2.4}
        color="#b5daf6"
      />
      <pointLight position={[2, 0.7, -2]} intensity={6} color="#ff995f" />
      <Drone
        selected={selected}
        onSelect={onSelect}
        spinning={spinning}
        exploded={exploded}
      />
      <gridHelper
        args={[20, 40, "#3c5060", "#2a3b48"]}
        position={[0, -1.95, 0]}
      />
      <CameraRig command={command} exploded={exploded} />
    </>
  );
}

function NoWebGL() {
  return (
    <div className="dl-no-webgl">
      <Box size={28} />
      <strong>3D rendering unavailable</strong>
      <span>
        Enable WebGL in your browser to rotate the model. The component index is
        available below.
      </span>
    </div>
  );
}
class ViewerBoundary extends Component {
  state = { error: false };
  static getDerivedStateFromError() {
    return { error: true };
  }
  render() {
    return this.state.error ? <NoWebGL /> : this.props.children;
  }
}

export default function DroneLab({ navigate }) {
  const [selected, setSelected] = useState("body");
  const [exploded, setExploded] = useState(false);
  const [spinning, setSpinning] = useState(false);
  const [angle, setAngle] = useState("Perspective");
  const [command, setCommand] = useState({
    type: "preset",
    angle: "Perspective",
  });
  const active = parts.find((part) => part.id === selected);
  const ActiveIcon = active.icon;
  const setView = (value) => {
    setAngle(value);
    setCommand({ type: "preset", angle: value });
  };
  function reset() {
    setExploded(false);
    setSpinning(false);
    setSelected("body");
    setView("Perspective");
  }

  return (
    <main className="drone-lab">
      <header className="dl-page-heading">
        <div>
          <div className="dl-eyebrow">
            <span /> Engineering lab
          </div>
          <h1>
            Drone <em>inspection.</em>
          </h1>
          <p>
            Explore the rescue quadcopter and inspect its ten component
            assemblies.
          </p>
        </div>
        <button
          className="dl-outline dl-flight-button"
          onClick={() => navigate("simulation")}
        >
          <Play size={15} /> Flight simulation
        </button>
      </header>
      <div className="dl-workbench">
        <section
          className="dl-view"
          aria-label="Interactive aircraft inspector"
        >
          <div className="dl-toolbar">
            <div className="dl-panel-title">
              <ScanLine size={16} /> Model viewer
            </div>
            <div className="dl-mode-switch" aria-label="Model view">
              <button
                className={!exploded ? "picked" : ""}
                aria-pressed={!exploded}
                onClick={() => setExploded(false)}
              >
                <Box size={14} /> Assembled
              </button>
              <button
                className={exploded ? "picked" : ""}
                aria-pressed={exploded}
                onClick={() => setExploded(true)}
              >
                <Layers3 size={14} /> Exploded
              </button>
            </div>
          </div>
          <div className="dl-canvas-wrap">
            <ViewerBoundary>
              <Canvas
                fallback={<NoWebGL />}
                camera={{
                  position: [4.3, 3, 5.5],
                  fov: 36,
                  near: 0.1,
                  far: 60,
                }}
                dpr={[1, 1.6]}
                gl={{ antialias: true }}
              >
                <Suspense fallback={null}>
                  <InspectionScene
                    {...{
                      selected,
                      onSelect: setSelected,
                      spinning,
                      exploded,
                      command,
                    }}
                  />
                </Suspense>
              </Canvas>
            </ViewerBoundary>
            <div className="dl-model-caption">
              <span className="dl-kicker">LIFE-LINK / AIRCRAFT</span>
              <strong>Rescue quadcopter</strong>
            </div>
            <div className="dl-corner dl-corner-tl" />
            <div className="dl-corner dl-corner-br" />
            <div className="dl-camera-tools">
              <button
                title="Zoom in"
                aria-label="Zoom in"
                onClick={() => setCommand({ type: "in" })}
              >
                <Plus size={17} />
              </button>
              <button
                title="Zoom out"
                aria-label="Zoom out"
                onClick={() => setCommand({ type: "out" })}
              >
                <Minus size={17} />
              </button>
              <button
                title="Reset inspection"
                aria-label="Reset inspection"
                onClick={reset}
              >
                <RotateCcw size={16} />
              </button>
            </div>
          </div>
          <div className="dl-viewbar">
            <label className="dl-camera-select">
              <Focus size={15} />
              <select
                aria-label="Camera view"
                value={angle}
                onChange={(e) => setView(e.target.value)}
              >
                {Object.keys(viewDirections).map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
              <ChevronDown size={13} />
            </label>
            <button
              className={"dl-rotor-control" + (spinning ? " running" : "")}
              onClick={() => setSpinning(!spinning)}
              aria-pressed={spinning}
            >
              {spinning ? <Pause size={14} /> : <Play size={14} />}{" "}
              {spinning ? "Pause rotors" : "Run rotors"}
            </button>
          </div>
          <div className="dl-footnote">
            <Orbit size={14} />
            <span>Drag to orbit</span>
            <span className="dl-foot-separator">/</span>
            <MousePointer2 size={13} />
            <span>Click a component to inspect</span>
          </div>
        </section>
        <aside className="dl-components">
          <div className="dl-index-heading">
            <span className="dl-panel-title">
              <ComponentIcon size={17} /> Component index
            </span>
            <span className="dl-counter">10</span>
          </div>
          <div className="dl-part-list" aria-label="Select a component">
            {parts.map((part) => {
              const Icon = part.icon;
              return (
                <button
                  key={part.id}
                  aria-pressed={selected === part.id}
                  onClick={() => setSelected(part.id)}
                  className={selected === part.id ? "active" : ""}
                >
                  <Icon size={16} />
                  <span>{part.title}</span>
                  {selected === part.id && (
                    <CircleDot className="dl-dot" size={14} />
                  )}
                </button>
              );
            })}
          </div>
        </aside>
      </div>
      <section className="dl-details" aria-live="polite">
        <div className="dl-detail-icon">
          <ActiveIcon size={24} />
        </div>
        <div>
          <div className="dl-kicker">{active.section} / Component detail</div>
          <h2>{active.title}</h2>
          <p>{active.detail}</p>
        </div>
      </section>
    </main>
  );
}
~~~~

</details>

<details><summary>src/drone/drone.css</summary>

[Open file](src/drone/drone.css)

~~~~css
.dl-page-heading,
.sos-heading {
  margin: 20px 0;
}
.dl-workbench {
  display: grid;
  grid-template-columns: minmax(0, 2.7fr) minmax(230px, 1fr);
  gap: 15px;
}
.dl-view,
.dl-components {
  overflow: hidden;
}
.dl-toolbar,
.dl-viewbar,
.dl-index-heading,
.dl-footnote {
  padding: 12px 16px;
}
.dl-canvas-wrap {
  height: clamp(350px, 50vh, 570px);
  position: relative;
}
.dl-model-caption,
.dl-camera-tools {
  position: absolute;
  bottom: 12px;
  left: 16px;
  display: grid;
}
.dl-camera-tools {
  left: auto;
  right: 12px;
  gap: 5px;
}
.dl-camera-tools button {
  padding: 6px;
}
.dl-part-list {
  padding: 0 12px 12px;
  display: grid;
  gap: 4px;
}
.dl-part-list button {
  border: 0;
  text-align: left;
}
.dl-details {
  display: flex;
  gap: 18px;
  margin-top: 16px;
}
.dl-dot {
  margin-left: auto;
}
.dl-eyebrow,
.dl-kicker,
.dl-footnote {
  color: #a6b6bd;
}
.dl-counter {
  color: #ff8b54;
}
.dl-no-webgl {
  display: grid;
  align-content: center;
  padding: 25px;
  height: 100%;
}
@media (max-width: 800px) {
  .dl-workbench {
    grid-template-columns: 1fr;
  }
  .dl-part-list {
    grid-template-columns: 1fr 1fr;
  }
  .dl-toolbar,
  .dl-page-heading {
    flex-wrap: wrap;
  }
}
~~~~

</details>

<details><summary>src/drone/modelGeometry.js</summary>

[Open file](src/drone/modelGeometry.js)

~~~~javascript
// This is a display model. Each group is a selectable assembly. Meshes of the same
// finish within one assembly are combined to keep the landscape simulation light.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const finishes = {
  shell: { color: "#d1d8d8", metalness: 0.28, roughness: 0.42 },
  shellEdge: { color: "#778991", metalness: 0.48, roughness: 0.43 },
  carbon: { color: "#273037", metalness: 0.37, roughness: 0.48 },
  rubber: { color: "#181e23", metalness: 0.04, roughness: 0.83 },
  steel: { color: "#939fa6", metalness: 0.75, roughness: 0.36 },
  black: { color: "#101820", metalness: 0.42, roughness: 0.4 },
  orange: { color: "#f96128", metalness: 0.25, roughness: 0.4 },
  lens: {
    color: "#1a536d",
    metalness: 0.8,
    roughness: 0.13,
    emissive: "#0d3345",
    emissiveIntensity: 0.3,
  },
  green: { color: "#5bf3b0", emissive: "#2aff91", emissiveIntensity: 1.65 },
  red: { color: "#ff593a", emissive: "#ff2612", emissiveIntensity: 1.55 },
};

const materials = Object.fromEntries(
  Object.entries(finishes).map(([name, finish]) => {
    const normal = new THREE.MeshStandardMaterial(finish);
    const highlighted = normal.clone();
    if (!["green", "red"].includes(name)) {
      highlighted.emissive.set("#f17631");
      highlighted.emissiveIntensity = 0.15;
    }
    return [name, { normal, highlighted }];
  }),
);

const up = new THREE.Vector3(0, 1, 0);
const vec = (values) => new THREE.Vector3(...values);

class Assembly {
  constructor(id, offset, origin = [0, 0, 0], spin = 0) {
    this.id = id;
    this.origin = origin;
    this.offset = offset;
    this.spin = spin;
    this.pieces = new Map();
  }

  add(geo, finish, pos = [0, 0, 0], rot = [0, 0, 0]) {
    const mesh = geo.index ? geo.toNonIndexed() : geo;
    if (mesh !== geo) geo.dispose();
    mesh.deleteAttribute("uv");
    mesh.applyQuaternion(
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)),
    );
    mesh.translate(...pos);
    if (!this.pieces.has(finish)) this.pieces.set(finish, []);
    this.pieces.get(finish).push(mesh);
  }

  box(finish, size, pos, rotation) {
    this.add(new THREE.BoxGeometry(...size), finish, pos, rotation);
  }

  cylinder(
    finish,
    top,
    bottom,
    height,
    pos,
    rotation = [0, 0, 0],
    segments = 16,
  ) {
    this.add(
      new THREE.CylinderGeometry(top, bottom, height, segments),
      finish,
      pos,
      rotation,
    );
  }

  pipe(finish, radius, from, to, segments = 12) {
    const a = vec(from);
    const b = vec(to);
    const direction = b.clone().sub(a);
    const geometry = new THREE.CylinderGeometry(
      radius,
      radius,
      direction.length(),
      segments,
    );
    geometry.applyQuaternion(
      new THREE.Quaternion().setFromUnitVectors(up, direction.normalize()),
    );
    this.add(geometry, finish, a.add(b).multiplyScalar(0.5).toArray());
  }

  // Stack beveled octagonal cross sections to form a molded, angular shell.
  hull(finish, rings, pos = [0, 0, 0]) {
    const corners = [
      [-0.68, -1],
      [0.68, -1],
      [1, -0.65],
      [1, 0.65],
      [0.68, 1],
      [-0.68, 1],
      [-1, 0.65],
      [-1, -0.65],
    ];
    const levels = rings.map(([width, depth, height]) =>
      corners.map(([x, z]) => [width * x, height, depth * z]),
    );
    const vertices = [];
    const face = (a, b, c) => vertices.push(...a, ...b, ...c);
    for (let i = 0; i < corners.length; i++) {
      const j = (i + 1) % corners.length;
      for (let k = 1; k < levels.length; k++) {
        const previous = levels[k - 1];
        const next = levels[k];
        face(previous[i], next[i], next[j]);
        face(previous[i], next[j], previous[j]);
      }
      const top = levels.at(-1);
      face([0, top[0][1], 0], top[j], top[i]);
      face([0, levels[0][0][1], 0], levels[0][i], levels[0][j]);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(vertices, 3),
    );
    geometry.computeVertexNormals();
    this.add(geometry, finish, pos);
  }

  finish() {
    const surfaces = [...this.pieces].map(([finish, pieces]) => {
      const geometry = mergeGeometries(pieces);
      pieces.forEach((piece) => piece.dispose());
      return { finish, geometry, ...materials[finish] };
    });
    this.pieces.clear();
    return {
      id: this.id,
      origin: this.origin,
      offset: this.offset,
      spin: this.spin,
      surfaces,
    };
  }
}

function makeBlade() {
  const shape = new THREE.Shape();
  shape.moveTo(0.07, -0.045);
  shape.quadraticCurveTo(0.21, -0.13, 0.53, -0.1);
  shape.quadraticCurveTo(0.79, -0.081, 0.91, 0.004);
  shape.quadraticCurveTo(0.926, 0.037, 0.862, 0.049);
  shape.quadraticCurveTo(0.43, 0.035, 0.24, 0.08);
  shape.lineTo(0.07, 0.045);
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: 0.018,
    bevelEnabled: false,
    curveSegments: 5,
  });
  geometry.rotateX(-Math.PI / 2 + 0.085);
  return geometry;
}

function buildModel() {
  const assemblies = [];
  function group(...args) {
    const a = new Assembly(...args);
    assemblies.push(a);
    return a;
  }

  const body = group("body", [0, 0, 0]);
  body.hull("carbon", [
    [0.38, 0.62, -0.24],
    [0.54, 0.75, -0.12],
    [0.56, 0.78, 0.13],
  ]);
  body.hull("rubber", [
    [0.56, 0.78, 0.125],
    [0.559, 0.78, 0.161],
  ]);
  body.hull("shell", [
    [0.56, 0.78, 0.16],
    [0.54, 0.75, 0.26],
    [0.365, 0.57, 0.39],
  ]);
  body.hull(
    "orange",
    [
      [0.205, 0.14, 0.0],
      [0.2, 0.136, 0.018],
    ],
    [0, 0.392, 0.32],
  );
  body.box("shell", [0.145, 0.009, 0.046], [0, 0.416, 0.32]);
  body.box("shell", [0.047, 0.01, 0.146], [0, 0.417, 0.32]);
  for (const side of [-1, 1]) {
    for (const z of [-0.42, 0.4]) {
      body.cylinder(
        "steel",
        0.033,
        0.038,
        0.012,
        [side * 0.302, 0.393, z],
        [0, 0, 0],
        6,
      );
    }
    for (let i = 0; i < 6; i++) {
      body.box(
        "black",
        [0.014, 0.075, 0.035],
        [side * 0.54, -0.002, -0.14 + i * 0.071],
      );
    }
  }

  const battery = group("battery", [0, -0.27, -1.05]);
  battery.hull(
    "rubber",
    [
      [0.31, 0.37, -0.26],
      [0.365, 0.44, -0.18],
      [0.365, 0.44, 0.06],
    ],
    [0, 0, -0.43],
  );
  battery.box("carbon", [0.59, 0.155, 0.08], [0, -0.105, -0.89]);
  battery.box("orange", [0.18, 0.055, 0.034], [0, -0.07, -0.944]);
  for (let i = 0; i < 4; i++) {
    battery.box(
      "green",
      [0.023, 0.018, 0.008],
      [-0.15 + i * 0.044, -0.145, -0.935],
    );
  }
  for (const x of [-0.23, 0.23]) {
    battery.box("black", [0.07, 0.026, 0.55], [x, -0.27, -0.45]);
  }

  const gps = group("gps", [0, 1.62, -0.2]);
  gps.cylinder("rubber", 0.15, 0.155, 0.034, [0, 0.415, -0.32]);
  gps.cylinder("steel", 0.058, 0.066, 0.095, [0, 0.472, -0.32]);
  gps.cylinder("carbon", 0.18, 0.145, 0.042, [0, 0.539, -0.32], [0, 0, 0], 28);
  gps.cylinder("shell", 0.12, 0.179, 0.062, [0, 0.588, -0.32], [0, 0, 0], 28);

  const relay = group("relay", [-0.72, 0.63, -0.77]);
  relay.hull(
    "black",
    [
      [0.18, 0.11, 0.0],
      [0.19, 0.12, 0.081],
      [0.15, 0.095, 0.13],
    ],
    [0, 0.255, -0.615],
  );
  for (const side of [-1, 1]) {
    relay.pipe(
      "steel",
      0.041,
      [side * 0.135, 0.313, -0.65],
      [side * 0.164, 0.425, -0.7],
    );
    relay.pipe(
      "rubber",
      0.025,
      [side * 0.164, 0.425, -0.7],
      [side * 0.205, 0.67, -0.81],
    );
  }

  const camera = group("camera", [0, -0.86, 0.91]);
  camera.cylinder("rubber", 0.16, 0.13, 0.085, [0, -0.201, 0.5]);
  camera.box("carbon", [0.44, 0.065, 0.16], [0, -0.265, 0.5]);
  for (const side of [-1, 1]) {
    camera.box("steel", [0.042, 0.226, 0.115], [side * 0.22, -0.36, 0.5]);
    camera.cylinder(
      "black",
      0.079,
      0.079,
      0.06,
      [side * 0.225, -0.442, 0.5],
      [0, 0, Math.PI / 2],
    );
  }
  camera.hull(
    "carbon",
    [
      [0.13, 0.14, -0.156],
      [0.206, 0.18, -0.09],
      [0.206, 0.18, 0.1],
      [0.145, 0.151, 0.15],
    ],
    [0, -0.43, 0.51],
  );
  camera.cylinder(
    "black",
    0.14,
    0.151,
    0.136,
    [0, -0.432, 0.717],
    [Math.PI / 2, 0, 0],
    32,
  );
  camera.cylinder(
    "steel",
    0.121,
    0.126,
    0.029,
    [0, -0.432, 0.797],
    [Math.PI / 2, 0, 0],
    32,
  );
  camera.cylinder(
    "lens",
    0.103,
    0.113,
    0.023,
    [0, -0.432, 0.823],
    [Math.PI / 2, 0, 0],
    32,
  );

  for (const side of [-1, 1]) {
    const gear = group("gear", [side * 0.4, -0.93, -0.08]);
    const skidX = side * 0.65;
    gear.pipe("carbon", 0.048, [skidX, -0.825, -0.78], [skidX, -0.825, 0.73]);
    gear.pipe("carbon", 0.044, [skidX, -0.825, 0.73], [skidX, -0.774, 0.86]);
    for (const end of [-1, 1]) {
      gear.pipe(
        "steel",
        0.05,
        [side * 0.37, -0.1, end * 0.4],
        [skidX, -0.803, end * 0.58],
      );
      gear.pipe(
        "rubber",
        0.062,
        [skidX, -0.825, end * 0.69],
        [skidX, -0.825, end * 0.49],
      );
      gear.pipe(
        "rubber",
        0.072,
        [side * 0.372, -0.105, end * 0.401],
        [side * 0.391, -0.174, end * 0.418],
      );
    }
    for (const end of [-1, 1]) {
      const x = side * 1.46;
      const z = end * 1.22;
      const arm = group("arms", [side * 0.56, 0, end * 0.42]);
      arm.pipe(
        "carbon",
        0.088,
        [side * 0.39, 0.055, end * 0.43],
        [x, 0.245, z],
      );
      arm.pipe("rubber", 0.044, [side * 0.44, -0.02, end * 0.3], [x, 0.205, z]);
      arm.pipe(
        "shellEdge",
        0.114,
        [side * 0.408, 0.057, end * 0.447],
        [side * 0.642, 0.099, end * 0.617],
      );
      arm.pipe(
        "orange",
        0.103,
        [side * 1.18, 0.193, end * 1.016],
        [side * 1.325, 0.22, end * 1.122],
      );
      arm.cylinder("carbon", 0.182, 0.12, 0.16, [x, 0.185, z]);

      const motor = group("motors", [side * 0.66, 0.61, end * 0.47]);
      motor.cylinder("black", 0.144, 0.162, 0.064, [x, 0.288, z]);
      motor.cylinder("steel", 0.14, 0.146, 0.016, [x, 0.329, z]);
      motor.cylinder("carbon", 0.121, 0.14, 0.123, [x, 0.396, z]);
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        motor.box(
          "black",
          [0.025, 0.062, 0.027],
          [x + Math.sin(a) * 0.129, 0.397, z + Math.cos(a) * 0.129],
          [0, a, 0],
        );
      }
      const lamp = group("lights", [side * 0.51, -0.34, end * 0.67]);
      lamp.cylinder("rubber", 0.096, 0.073, 0.065, [x, 0.075, z]);
      lamp.cylinder(end > 0 ? "red" : "green", 0.072, 0.055, 0.045, [
        x,
        0.028,
        z,
      ]);

      const rotor = group(
        "propellers",
        [side * 0.66, 1.31, end * 0.47],
        [x, 0.474, z],
        side * end,
      );
      rotor.add(makeBlade(), "carbon");
      rotor.add(makeBlade(), "carbon", [0, 0, 0], [0, Math.PI, 0]);
      rotor.cylinder("black", 0.087, 0.106, 0.047, [0, 0.006, 0]);
      rotor.cylinder("steel", 0.055, 0.061, 0.041, [0, 0.05, 0], [0, 0, 0], 6);
    }
  }
  return assemblies.map((a) => a.finish());
}

// Delay geometry allocation until the simulation or inspector mounts.
let cached;
export function getDroneGeometry() {
  if (!cached) cached = buildModel();
  return cached;
}
~~~~

</details>

<details><summary>src/main.jsx</summary>

[Open file](src/main.jsx)

~~~~jsx
import React, { lazy, Suspense, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Activity,
  Radio,
  Play,
  Compass,
  Box,
  TowerControl,
  Satellite,
  MapPin,
  Smartphone,
  Menu,
  ChevronRight,
  Scan,
  Network,
  ShieldCheck,
  RadioTower,
} from "lucide-react";
import { startOutbox } from "./sos/outbox";
import { api } from "./api";
import "./style.css";
const Dashboard = lazy(() => import("./dashboard/Dashboard"));
const Simulation = lazy(() => import("./simulation/Simulation"));
const Drone = lazy(() => import("./drone/DroneLab"));
const Sos = lazy(() => import("./sos/Sos"));
const routes = {
  overview: "Overview",
  dashboard: "Command centre",
  simulation: "3D simulation",
  drone: "Drone lab",
  technology: "Technology",
};
function Brand() {
  return (
    <a href="#overview" className="brand">
      <span>
        <Activity size={25} />
      </span>
      LIFE-LINK
    </a>
  );
}
function Flow({ tech = false }) {
  const items = tech
    ? [
        [
          Smartphone,
          "Person",
          "A handset records a GPS-tagged distress message.",
        ],
        [
          Radio,
          "Drone relay",
          "A future airborne receiver could buffer the message during a network outage.",
        ],
        [
          RadioTower,
          "Ground node",
          "A ground station would receive and forward stored messages when a link returns.",
        ],
        [
          TowerControl,
          "Command centre",
          "Operators review reports and coordinate rescue efforts.",
        ],
      ]
    : [
        [Smartphone, "One-tap SOS", "Tap the test SOS button on the handset."],
        [
          MapPin,
          "GPS location",
          "Allow browser location access to capture your coordinates.",
        ],
        [
          Satellite,
          "Alert transmission",
          "The browser sends the alert when it can reach the server.",
        ],
        [
          ShieldCheck,
          "Rescue coordination",
          "An operator checks its location, verifies the report and updates its status.",
        ],
      ];
  return (
    <div className="flow">
      {items.map(([Icon, title, desc], i) => (
        <article key={title}>
          <Icon />
          <small>STEP 0{i + 1}</small>
          <h3>{title}</h3>
          <p>{desc}</p>
        </article>
      ))}
    </div>
  );
}
function Home() {
  return (
    <>
      <section className="hero">
        <div className="hero-copy">
          <small>
            <i /> EMERGENCY CONNECTIVITY REIMAGINED
          </small>
          <h1>
            WHEN EVERY SECOND
            <br />
            MATTERS,{" "}
            <em>
              CONNECTION
              <br />
              SAVES LIVES.
            </em>
          </h1>
          <p>
            Bridging the communication gap between people in danger and those
            who can help. Building a smarter emergency response ecosystem
            powered by GPS-based SOS alerts, intelligent coordination and
            future-ready drone communication.
          </p>
          <div className="actions">
            <a className="hot" href="#how">
              <Compass size={17} /> Explore LIFE-LINK
            </a>
            <a href="#simulation">
              <Play size={16} /> Experience Live Demo
            </a>
          </div>
        </div>
        <div className="photo-caption">
          <Scan size={18} /> FLOOD RESCUE · CONCEPT VISUAL
        </div>
      </section>
      <div className="section-title">
        <div>
          <small>OPERATIONS CONSOLE</small>
          <h2>Mission control</h2>
        </div>
        <span className="tag">PROTOTYPE</span>
      </div>
      <div className="modules">
        {[
          [
            Radio,
            "Test SOS",
            "Capture a location and register a test alert.",
            "sos",
          ],
          [
            TowerControl,
            "Command centre",
            "Review incoming alerts and relay status.",
            "dashboard",
          ],
          [
            Box,
            "Simulation range",
            "Run three interactive rescue scenarios.",
            "simulation",
          ],
          [
            Scan,
            "Drone inspection",
            "Explore the aircraft component by component.",
            "drone",
          ],
        ].map(([Icon, title, desc, path]) => (
          <a href={"#" + path} key={path}>
            <Icon />
            <h3>{title}</h3>
            <p>{desc}</p>
            <ChevronRight className="go" />
          </a>
        ))}
      </div>
      <section id="how" className="content">
        <small>THE RESPONSE SEQUENCE</small>
        <h2>How LIFE-LINK works</h2>
        <Flow />
      </section>
    </>
  );
}
function Info({ route }) {
  return (
    <section className="content">
      <small>LIFE-LINK ENGINEERING</small>
      {route === "technology" ? (
        <>
          <h1>Relay architecture</h1>
          <p>
            Future development · hardware integration planned. The simulation
            models how store-and-forward messaging could connect people across a
            disrupted region.
          </p>
          <Flow tech />
          <a className="hot" href="#simulation">
            <Play /> Explore the simulation
          </a>
        </>
      ) : route === "contact" ? (
        <>
          <h1>Contact the project team</h1>
          <p>
            For collaboration, open the LIFE-LINK repository on GitHub and use
            its Issues tab when enabled. Keep personal locations out of public
            issues.
          </p>
          <h3>Project brief</h3>
          <p>
            For engineering mentors and collaborators interested in GPS-based
            coordination, disaster communications and public safety.
          </p>
          <a href="#about" className="btn">
            About the project
          </a>
        </>
      ) : (
        <>
          <h1>About LIFE-LINK</h1>
          <p>
            LIFE-LINK is an engineering innovation project that explores
            GPS-based rescue coordination, disaster response and drone-assisted
            emergency communication.
          </p>
          <h3>Mission</h3>
          <p>
            To make emergency communication faster, smarter and more accessible
            when traditional infrastructure fails.
          </p>
          <h3>Vision</h3>
          <p>
            An interconnected emergency response ecosystem where no distress
            signal goes unnoticed.
          </p>
        </>
      )}
    </section>
  );
}
const training = import.meta.env.VITE_TRAINING_EDITION === "1";

function App() {
  const get = () => window.location.hash.slice(1) || "overview";
  const [route, set] = useState(get),
    [menu, toggle] = useState(false),
    [online, status] = useState(null);
  useEffect(() => {
    const change = () => {
      set(get());
      toggle(false);
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", change);
    if (training) return () => window.removeEventListener("hashchange", change);
    const stop = startOutbox();
    let alive = true;
    const poll = () =>
      api("health")
        .then(() => alive && status(true))
        .catch(() => alive && status(false));
    poll();
    const t = setInterval(poll, 15000);
    return () => {
      alive = false;
      clearInterval(t);
      stop();
      window.removeEventListener("hashchange", change);
    };
  }, []);
  useEffect(() => {
    if (route === "how") document.getElementById("how")?.scrollIntoView();
  }, [route]);
  const navigate = (k) => {
    window.location.hash = k;
  };
  const page = {
    dashboard: Dashboard,
    simulation: Simulation,
    drone: Drone,
    sos: Sos,
  }[route];
  const Page = page;
  return (
    <>
      <header className="top">
        <Brand />
        <button
          className="menu"
          onClick={() => toggle(!menu)}
          aria-label="Toggle navigation"
        >
          <Menu />
        </button>
        <nav className={menu ? "open" : ""}>
          {Object.entries(routes).map(([key, title]) => (
            <a
              key={key}
              className={route === key ? "active" : ""}
              href={"#" + key}
            >
              {title}
            </a>
          ))}
        </nav>
        <a className="sos-link-top" href="#sos">
          <Radio size={16} /> SOS Demo
        </a>
      </header>
      <div className="frame">
        <div className="system">
          <span>
            <Network size={14} /> RESPONSE NETWORK
          </span>
          <b style={{ color: online ? "#72deb2" : "#c1c7ce" }}>
            ●{" "}
            {training
              ? "OFFLINE TRAINING"
              : online === null
                ? "CONNECTING"
                : online
                  ? "SYSTEM ONLINE"
                  : "SERVER OFFLINE"}
          </b>
        </div>
        <Suspense fallback={<p>Loading workspace…</p>}>
          {training && route === "sos" ? (
            <section className="panel">
              <small>OFFLINE TRAINING</small>
              <h1>Practice a test SOS</h1>
              <p>
                Choose a scenario and tap Trigger SOS to register a training
                report in this tab. For a browser GPS test, start the full Flask
                platform using the README.
              </p>
              <a className="hot" href="#simulation">
                Open rescue simulation
              </a>
            </section>
          ) : Page ? (
            <Page navigate={navigate} />
          ) : ["about", "technology", "contact"].includes(route) ? (
            <Info route={route} />
          ) : (
            <Home />
          )}
        </Suspense>
      </div>
      <footer>
        <Brand />
        <div>
          {[
            ["about", "About"],
            ["how", "How it works"],
            ["technology", "Technology"],
            ["simulation", "3D simulation"],
            ["dashboard", "Dashboard demo"],
            ["contact", "Contact"],
          ].map(([key, label]) => (
            <a key={key} href={"#" + key}>
              {label}
            </a>
          ))}
        </div>
        <small>© LIFE-LINK · Engineering prototype</small>
      </footer>
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
~~~~

</details>

<details><summary>src/simulation/Simulation.jsx</summary>

[Open file](src/simulation/Simulation.jsx)

~~~~jsx
import React, { useMemo, useRef, useState, useEffect, Component } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Line, OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import Drone from "../drone/Drone";
import { buildCity } from "./city";
import {
  scenarios,
  personPosition,
  padPosition,
  commandPosition,
  relayPosition,
} from "./scenarios";
import { api, createAlert } from "../api";

function Scene({ s, sos, locate, flight, relay, delivered, onStation }) {
  const city = useMemo(() => buildCity(s.id), [s.id]);
  useEffect(() => () => city.dispose(), [city]);
  const person = useMemo(
    () => new THREE.Vector3(...personPosition(s.id)),
    [s.id],
  );
  const target = useMemo(
    () => person.clone().add(new THREE.Vector3(2, 10, 0)),
    [person],
  );
  const aircraft = useRef(),
    pulse = useRef(),
    controls = useRef(),
    packet = useRef(),
    started = useRef(null),
    arrived = useRef(false);
  useEffect(() => {
    if (locate && controls.current) {
      controls.current.target.copy(person);
      controls.current.object.position
        .copy(person)
        .add(new THREE.Vector3(18, 16, 23));
      controls.current.update();
    }
  }, [locate, person]);
  useFrame((state, dt) => {
    if (flight) {
      started.current ??= state.clock.elapsedTime;
      const t = Math.min(1, (state.clock.elapsedTime - started.current) / 5);
      if (t === 1 && !arrived.current) {
        arrived.current = true;
        onStation();
      }
      aircraft.current.position.set(...padPosition);
      aircraft.current.position.y += 1.3 + Math.min(1, t * 3) * 12;
      aircraft.current.position.lerp(target, Math.max(0, (t - 0.3) / 0.7));
    }
    if (pulse.current) {
      const f = (state.clock.elapsedTime * 0.65) % 1;
      pulse.current.scale.setScalar(1 + f * 3);
      pulse.current.material.opacity = 0.9 * (1 - f);
    }
    if (packet.current) {
      const t = (state.clock.elapsedTime * 0.45) % 1;
      const a = aircraft.current.position,
        b = new THREE.Vector3(...relayPosition),
        c = new THREE.Vector3(...commandPosition);
      packet.current.position.copy(a).lerp(b, t);
      if (delivered && t > 0.5)
        packet.current.position.copy(b).lerp(c, (t - 0.5) * 2);
    }
  });
  return (
    <>
      <color attach="background" args={["#879fa9"]} />
      <ambientLight intensity={1.6} />
      <directionalLight position={[25, 55, 30]} intensity={2.5} />
      <primitive object={city.group} />
      {s.id === "flood" && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.62, 0]}>
          <planeGeometry args={[84, 61]} />
          <meshStandardMaterial
            color="#4095ac"
            transparent
            opacity={0.64}
            roughness={0.23}
          />
        </mesh>
      )}
      <group position={person}>
        <mesh position={[0, 0.85, 0]}>
          <capsuleGeometry args={[0.31, 0.8, 4, 8]} />
          <meshStandardMaterial color="#ff772b" />
        </mesh>
        <mesh position={[0, 1.72, 0]}>
          <sphereGeometry args={[0.27, 12, 10]} />
          <meshStandardMaterial color="#a67953" />
        </mesh>
        {[-1, 1].map((i) => (
          <mesh key={i} position={[i * 0.19, 0.24, 0]}>
            <boxGeometry args={[0.22, 0.48, 0.24]} />
            <meshStandardMaterial color="#242e38" />
          </mesh>
        ))}
        <mesh position={[0, 2.5, 0]}>
          <octahedronGeometry args={[0.5]} />
          <meshBasicMaterial color={sos ? "#ff2828" : "#ffc45a"} />
        </mesh>
        {sos && (
          <mesh
            ref={pulse}
            rotation={[-Math.PI / 2, 0, 0]}
            position={[0, 0.15, 0]}
          >
            <ringGeometry args={[0.8, 1, 40]} />
            <meshBasicMaterial
              color="#ff3333"
              transparent
              side={THREE.DoubleSide}
            />
          </mesh>
        )}
      </group>
      <group
        ref={aircraft}
        position={[padPosition[0], padPosition[1] + 1.3, padPosition[2]]}
      >
        <Drone scale={1.3} spinning={flight} />
      </group>
      {relay && (
        <>
          <Line
            points={[person.toArray(), target.toArray(), relayPosition]}
            color="#31f2c5"
            lineWidth={2}
          />
          <mesh ref={packet}>
            <sphereGeometry args={[0.43, 12, 8]} />
            <meshBasicMaterial color="#fff6a1" />
          </mesh>
        </>
      )}
      {delivered && (
        <Line
          points={[relayPosition, commandPosition]}
          color="#ff995d"
          lineWidth={3}
        />
      )}
      <OrbitControls
        ref={controls}
        makeDefault
        minDistance={7}
        maxDistance={135}
        maxPolarAngle={1.5}
      />
    </>
  );
}
class Boundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <p>Enable WebGL 2 in your browser to view the rescue terrain.</p>
    ) : (
      this.props.children
    );
  }
}
function Run({ s, navigate }) {
  const [alert, A] = useState(null),
    [loc, L] = useState(0),
    [flight, F] = useState(false),
    [relay, R] = useState(false),
    [sent, S] = useState(false),
    [busy, B] = useState(false),
    [message, M] = useState("Awaiting scenario input."),
    [ready, Q] = useState(false);
  const uuid = useRef(null);
  async function trigger() {
    B(true);
    try {
      uuid.current ??= crypto.randomUUID();
      const r = await createAlert({
        request_id: uuid.current,
        source: "simulation",
        latitude: s.latitude,
        longitude: s.longitude,
        label: s.title + " · training scenario",
      });
      A(r.alert);
      M(
        s.id === "outage"
          ? "Simulated distress packet buffered."
          : "Simulated SOS recorded in dashboard.",
      );
    } catch (e) {
      M(e.message);
    } finally {
      B(false);
    }
  }
  async function send() {
    B(true);
    try {
      await api("alerts/" + alert.id, {
        method: "PATCH",
        body: { delivery: "delivered" },
      });
      S(true);
      M("Simulated packet delivered to the command centre.");
    } catch (e) {
      M(e.message);
    } finally {
      B(false);
    }
  }
  return (
    <div className="split">
      <section className="panel">
        <h2>{s.region}</h2>
        <div className="stage">
          <Boundary>
            <Canvas camera={{ position: [48, 52, 57], fov: 46 }} dpr={[1, 1.5]}>
              <Scene
                s={s}
                sos={!!alert}
                locate={loc}
                flight={flight}
                onStation={() => {
                  Q(true);
                  M("Aircraft on station.");
                }}
                relay={relay}
                delivered={sent}
              />
            </Canvas>
          </Boundary>
        </div>
        <p>Drag to orbit · scroll or pinch to zoom</p>
        <small>
          SCENARIO GPS ·{" "}
          {alert || loc ? s.latitude + ", " + s.longitude : "awaiting location"}
        </small>
      </section>
      <section className="panel stack">
        <h2>Flight controls</h2>
        <p>{s.description}</p>
        <button disabled={busy || !!alert} onClick={trigger}>
          Trigger SOS
        </button>
        <button
          onClick={() => {
            L((n) => n + 1);
            M("Camera centred on the resident.");
          }}
        >
          Locate person
        </button>
        <button
          disabled={flight}
          onClick={() => {
            F(true);
            M("Aircraft taking off.");
          }}
        >
          Launch drone
        </button>
        <button
          disabled={!ready || relay}
          onClick={() => {
            R(true);
            M("Airborne relay connected to ground node.");
          }}
        >
          Activate communication relay
        </button>
        <button disabled={!relay || !alert || sent || busy} onClick={send}>
          Send alert to command centre
        </button>
        <div role="status">
          <small>MISSION LOG</small>
          <p>{message}</p>
          {alert && <small>SOS {alert.id}</small>}
        </div>
        <button onClick={() => navigate("dashboard")}>Open dashboard</button>
      </section>
    </div>
  );
}
export default function Simulation({ navigate }) {
  const [s, S] = useState(scenarios[0]),
    [run, N] = useState(0);
  return (
    <main>
      <div className="heading">
        <small>VIRTUAL TRAINING RANGE</small>
        <h1>Rescue simulation</h1>
        <p>
          Simulated flight and communications. All scenario coordinates are
          training fixtures.
        </p>
      </div>
      <div className="buttons" style={{ marginBottom: 16 }}>
        {scenarios.map((x) => (
          <button
            key={x.id}
            className={x === s ? "chosen" : ""}
            onClick={() => S(x)}
          >
            {x.title}
          </button>
        ))}
        <button onClick={() => N((n) => n + 1)}>Reset simulation</button>
        <button onClick={() => navigate("drone")}>Inspect drone</button>
      </div>
      <Run key={s.id + run} s={s} navigate={navigate} />
    </main>
  );
}
~~~~

</details>

<details><summary>src/simulation/city.js</summary>

[Open file](src/simulation/city.js)

~~~~javascript
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// A seeded generator gives each scenario a repeatable arrangement of small details.
function generator(seed) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function texture(width, height, draw, repeat = true) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext("2d"));
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  if (repeat) map.wrapS = map.wrapT = THREE.RepeatWrapping;
  return map;
}

function facade(wall, accent, seed) {
  const random = generator(seed);
  return texture(128, 128, (ctx) => {
    ctx.fillStyle = wall;
    ctx.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 1400; i++) {
      ctx.fillStyle =
        random() > 0.5 ? "rgba(35,29,21,.08)" : "rgba(255,250,220,.09)";
      ctx.fillRect(
        random() * 128,
        random() * 128,
        1 + random() * 4,
        1 + random() * 3,
      );
    }
    ctx.fillStyle = "rgba(46,42,31,.18)";
    ctx.fillRect(0, 112, 128, 7);
    ctx.fillStyle = accent;
    ctx.fillRect(18, 25, 86, 68);
    const glass = ctx.createLinearGradient(0, 25, 65, 93);
    glass.addColorStop(0, "#77888b");
    glass.addColorStop(0.45, "#54676d");
    glass.addColorStop(1, "#283b41");
    ctx.fillStyle = glass;
    ctx.fillRect(23, 30, 76, 56);
    ctx.fillStyle = "#3a4342";
    ctx.fillRect(60, 29, 4, 59);
    ctx.fillRect(22, 52, 78, 3);
    ctx.fillStyle = "#d2c7ae";
    ctx.fillRect(14, 91, 94, 4);
    ctx.fillStyle = "rgba(25,29,28,.25)";
    ctx.fillRect(17, 95, 90, 4);
  });
}

function label(text, color, background) {
  return texture(
    512,
    96,
    (ctx) => {
      ctx.fillStyle = background;
      ctx.fillRect(0, 0, 512, 96);
      ctx.fillStyle = color;
      ctx.font = "bold 46px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(text, 256, 51, 478);
    },
    false,
  );
}

export function buildCity(scenario) {
  const random = generator(1493);
  const group = new THREE.Group();
  const batches = new Map();
  const materials = [];
  const maps = [];
  const rotation = new THREE.Euler();
  const transform = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const position = new THREE.Vector3();
  const unit = new THREE.Vector3(1, 1, 1);
  function material(color, extras = {}) {
    const mat = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.85,
      ...extras,
    });
    materials.push(mat);
    if (extras.map) maps.push(extras.map);
    return mat;
  }
  // Static pieces sharing a material are drawn together, including the vegetation.
  function put(geometry, mat, x, y, z, rx = 0, ry = 0, rz = 0) {
    geometry.applyMatrix4(
      transform.compose(
        position.set(x, y, z),
        quaternion.setFromEuler(rotation.set(rx, ry, rz)),
        unit,
      ),
    );
    geometry.clearGroups();
    if (!batches.has(mat)) batches.set(mat, []);
    batches.get(mat).push(geometry.index ? geometry.toNonIndexed() : geometry);
    if (geometry.index) geometry.dispose();
  }
  function box(x, y, z, w, h, d, mat, ry = 0, rz = 0, rx = 0) {
    put(new THREE.BoxGeometry(w, h, d), mat, x, y, z, rx, ry, rz);
  }
  function pipe(a, b, r, mat, r2 = r, sides = 6) {
    const start = new THREE.Vector3(...a),
      end = new THREE.Vector3(...b);
    const direction = end.clone().sub(start);
    const geom = new THREE.CylinderGeometry(r2, r, direction.length(), sides);
    geom.applyQuaternion(
      new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        direction.normalize(),
      ),
    );
    const mid = start.lerp(end, 0.5);
    put(geom, mat, mid.x, mid.y, mid.z);
  }
  const wallMats = [
    ["#c1b9a2", "#535955"],
    ["#acaaa1", "#515d60"],
    ["#beac92", "#544e43"],
    ["#8f9992", "#3d4948"],
    ["#c9c2b1", "#4c5152"],
  ].map(([w, a], i) => material("#ffffff", { map: facade(w, a, 315 + i) }));
  const structural = material("#8e948a");
  const lightRoof = material("#b2b4a5"),
    darkRoof = material("#657476");
  const white = material("#ebe4cf"),
    lineMat = material("#c6bd9d");
  const rescueOrange = material("#f77b36"),
    red = material("#b74833");
  const asphalt = material("#4a5355"),
    concrete = material("#909183");
  const dark = material("#35484c"),
    metal = material("#98a8a1", { metalness: 0.38, roughness: 0.58 });
  const solar = material("#36596a", { metalness: 0.38, roughness: 0.32 }),
    glass = material("#517382", { roughness: 0.24 });
  const ground = material(scenario === "quake" ? "#8c8269" : "#6f8063");
  const exposed = material("#695d4a"),
    stone = material("#838078");
  const foliage = ["#607957", "#728459", "#516e56", "#809164"].map((c) =>
    material(c, { flatShading: true }),
  );
  const wood = material("#6b6150"),
    lamps = material("#f1c888", {
      emissive: "#dc9d46",
      emissiveIntensity: 0.36,
    });
  // A raised terrain section and a continuous horizon keep the work area navigable from every angle.
  box(0, -0.85, 0, 84, 1.7, 66, exposed);
  box(0, -0.04, 0, 84, 0.22, 66, ground);
  box(0, -1.74, 0, 85, 0.14, 67, dark);
  const field = new THREE.PlaneGeometry(670, 670, 85, 85);
  field.rotateX(-Math.PI / 2);
  const fp = field.attributes.position;
  const colors = [];
  for (let i = 0; i < fp.count; i++) {
    const x = fp.getX(i),
      z = fp.getZ(i),
      r = Math.hypot(x, z);
    const hill = Math.exp(-Math.pow((r - 172) / 69, 2));
    const y =
      r < 72
        ? -2.2
        : -2.2 +
          hill *
            (11 +
              7 * Math.sin(0.053 * x + 0.054 * z) +
              4 * Math.cos(0.086 * z) +
              13 * Math.pow(Math.cos(x * 0.019 - z * 0.024), 4));
    fp.setY(i, y);
    const c = new THREE.Color().setHSL(
      0.28 + random() * 0.027,
      0.095 + random() * 0.045,
      0.33 + random() * 0.052 + y * 0.002,
    );
    colors.push(c.r, c.g, c.b);
  }
  field.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  field.computeVertexNormals();
  const hills = new THREE.Mesh(
    field,
    material("#ffffff", { vertexColors: true, flatShading: true }),
  );
  group.add(hills);

  const xs = [-29, -11, 8, 27],
    zs = [-23, -7, 12, 26];
  xs.forEach((x) => {
    box(x, 0.085, 0, 4.5, 0.09, 66, asphalt);
    for (let z = -31; z < 32; z += 4.7)
      if (!zs.some((v) => Math.abs(v - z) < 3))
        box(x, 0.145, z, 0.1, 0.012, 1.7, lineMat);
  });
  zs.forEach((z) => {
    box(0, 0.1, z, 84, 0.08, 4.2, asphalt);
    for (let x = -39; x < 40; x += 4.7)
      if (!xs.some((v) => Math.abs(v - x) < 3))
        box(x, 0.153, z, 1.7, 0.012, 0.1, lineMat);
  });
  // Raised sidewalks remain visible at intersections and around the flooded residential blocks.
  for (const [x, w] of [
    [-20, 12.2],
    [-1.6, 13.4],
    [17.5, 13.1],
  ]) {
    for (const [z, d] of [
      [-15, 10.4],
      [2.5, 13],
      [19, 8.1],
    ]) {
      box(x, 0.19, z, w + 0.8, 0.28, d + 0.8, concrete);
      box(x, 0.345, z, w, 0.05, d, ground);
    }
  }
  function face(x, y, z, w, h, ry, mat) {
    const geom = new THREE.PlaneGeometry(w, h);
    const uv = geom.attributes.uv;
    for (let i = 0; i < uv.count; i++)
      uv.setXY(
        i,
        uv.getX(i) * Math.max(1, Math.round(w / 2.1)),
        uv.getY(i) * Math.max(1, Math.round(h / 2.3)),
      );
    put(geom, mat, x, y, z, 0, ry);
  }
  function building(x, z, w, d, h, variation, damaged = false) {
    const base = 0.36,
      top = base + h,
      m = wallMats[variation % wallMats.length];
    face(x, base + h / 2, z + d / 2, w, h, 0, m);
    face(x, base + h / 2, z - d / 2, w, h, Math.PI, m);
    face(x + w / 2, base + h / 2, z, d, h, Math.PI / 2, m);
    face(x - w / 2, base + h / 2, z, d, h, -Math.PI / 2, m);
    box(
      x,
      top,
      z,
      w + 0.2,
      0.19,
      d + 0.2,
      variation % 2 ? darkRoof : lightRoof,
    );
    box(x, top + 0.17, z - d * 0.5, w + 0.2, 0.32, 0.15, structural);
    if (!damaged) {
      box(x, top + 0.17, z + d * 0.5, w + 0.2, 0.32, 0.15, structural);
      box(x - w * 0.5, top + 0.17, z, 0.14, 0.32, d, structural);
      box(x + w * 0.5, top + 0.17, z, 0.14, 0.32, d, structural);
    }
    box(
      x + w * 0.18,
      top + 0.59,
      z - d * 0.15,
      w * 0.27,
      0.98,
      d * 0.31,
      structural,
    );
    box(
      x + w * 0.18,
      top + 1.1,
      z - d * 0.15,
      w * 0.3,
      0.09,
      d * 0.34,
      darkRoof,
    );
    if (variation % 3 === 0) {
      box(
        x - w * 0.21,
        top + 0.19,
        z - d * 0.17,
        w * 0.26,
        0.11,
        d * 0.41,
        solar,
        0.04,
        0,
        -0.12,
      );
      for (let i = 0; i < 3; i++)
        box(
          x - w * 0.29 + i * w * 0.081,
          top + 0.254,
          z - d * 0.17,
          0.036,
          0.052,
          d * 0.41,
          metal,
        );
    } else {
      pipe(
        [x - w * 0.21, top + 0.04, z - d * 0.15],
        [x - w * 0.21, top + 1.11, z - d * 0.15],
        0.58,
        dark,
        0.56,
        12,
      );
      pipe(
        [x - w * 0.21, top + 0.95, z - d * 0.15],
        [x - w * 0.21, top + 1.03, z - d * 0.15],
        0.58,
        metal,
        0.58,
        12,
      );
    }
    if (h > 5) {
      pipe(
        [x + w * 0.28, top + 0.13, z + d * 0.32],
        [x + w * 0.28, top + 2.15, z + d * 0.32],
        0.035,
        metal,
      );
      box(x + w * 0.28, top + 1.87, z + d * 0.32, 1.05, 0.044, 0.052, metal);
    }
    if (damaged) {
      for (let i = 0; i < 5; i++) {
        const xx = x + (random() - 0.5) * w * 0.8,
          zz = z + d * 0.55 + random() * 1.7;
        box(
          xx,
          0.46 + random() * 0.18,
          zz,
          0.45 + random() * 1.3,
          0.3 + random() * 0.35,
          0.7,
          stone,
          random() * 2,
          random() * 0.34,
        );
      }
      for (let i = 0; i < 4; i++)
        pipe(
          [x - w * 0.43 + i * 0.52, top + 0.1, z + d * 0.47],
          [
            x - w * 0.43 + i * 0.52 + 0.13,
            top + random() * 0.64 + 0.18,
            z + d * 0.47,
          ],
          0.025,
          metal,
        );
    }
  }
  const blocks = [
    [-21, -17, 7.6, 5.5, 7, 0],
    [-17, -12.1, 4.4, 3.8, 4.4, 1],
    [-4, -17.8, 5.8, 5.3, 9.1, 2],
    [2.9, -12.7, 4.9, 5.05, 4.6, 3],
    [-22.8, 0, 5.7, 8.5, 6.85, 4],
    [-17, 4.3, 4.7, 4.8, 4.6, 1],
    [-3.4, 3.6, 7.7, 7.3, 6.98, 2],
    [19, 2.7, 7.1, 5.8, 4.6, 0],
    [14, -1.3, 3.9, 5.7, 6.9, 3],
    [-20.8, 19.1, 7, 4.9, 4.6, 1],
    [-2.5, 19.6, 6.8, 4.7, 4.65, 4],
    [17, 20.5, 9.7, 3.7, 2.45, 3],
    [-36, -14, 5.4, 6.8, 4.65, 2],
    [-36.2, 6, 4.7, 5.6, 4.6, 4],
    [35.8, 1, 5.4, 5.3, 4.6, 3],
    [35, 19.5, 6.2, 5, 2.35, 0],
    [-20.4, -28.5, 6, 3.7, 2.3, 0],
    [1.4, -28.5, 7.3, 4.5, 4.6, 1],
  ];
  blocks.forEach(([x, z, w, d, h, i], n) => {
    const damage = scenario === "quake" && [2, 4, 5, 9, 15].includes(n);
    building(x, z, w, d, damage ? h * 0.54 : h, i, damage);
  });
  // The command site includes a dedicated pad, a glass-fronted control room and a rooftop antenna.
  box(19, 0.54, -16.6, 13.8, 0.42, 9.4, concrete);
  box(19, 2.48, -16.6, 10.5, 3.6, 6.7, dark);
  box(19, 2.76, -13.21, 9.63, 1.3, 0.11, glass);
  for (let i = 0; i < 7; i++)
    box(14.36 + i * 1.52, 2.76, -13.13, 0.095, 1.45, 0.12, metal);
  box(19, 4.38, -16.6, 11.2, 0.28, 7.35, lightRoof);
  box(19, 4.49, -13.06, 11.2, 0.15, 0.19, rescueOrange);
  box(20.7, 4.79, -17.25, 3.3, 0.69, 2.1, darkRoof);
  const sign = material("#ffffff", {
    map: label("L I F E - L I N K", "#ffbc83", "#253b41"),
  });
  put(new THREE.PlaneGeometry(4.45, 0.82), sign, 16.5, 3.87, -13.205);
  box(29.6, 0.42, -15, 7.6, 0.62, 7.5, darkRoof);
  for (const side of [-1, 1]) {
    box(29.6 + side * 3.26, 0.75, -15, 0.09, 0.035, 6.63, lineMat);
    box(29.6, 0.75, -15 + side * 3.26, 6.59, 0.035, 0.09, lineMat);
    box(29.6 + side * 0.66, 0.76, -15, 0.23, 0.03, 2.15, white);
    for (const end of [-1, 1])
      box(29.6 + side * 3.53, 0.87, -15 + end * 3.47, 0.18, 0.2, 0.18, lamps);
  }
  box(29.6, 0.76, -15, 1.43, 0.03, 0.22, white);
  function tower(x, z, height, failed = false) {
    box(x, 0.54, z, 3.3, 0.55, 3.3, concrete);
    const tx = failed ? 0.9 : 0,
      mat = failed ? wood : metal;
    for (const i of [-1, 1])
      for (const j of [-1, 1]) {
        pipe(
          [x + i * 0.89, 0.8, z + j * 0.89],
          [x + i * 0.22 + tx, height, z + j * 0.22],
          0.074,
          mat,
          0.041,
        );
        const tiers = 4;
        for (let k = 0; k < tiers; k++) {
          const t = k / tiers,
            tt = (k + 1) / tiers,
            s = 0.89 - 0.67 * t,
            ss = 0.89 - 0.67 * tt,
            y = 0.8 + (height - 0.8) * t,
            yy = 0.8 + (height - 0.8) * tt;
          pipe(
            [x + i * s + tx * t, y, z + j * s],
            [x + i * ss + tx * tt, yy, z - j * ss],
            0.035,
            mat,
          );
          pipe(
            [x + i * s + tx * t, y, z + j * s],
            [x - i * ss + tx * tt, yy, z + j * ss],
            0.035,
            mat,
          );
        }
      }
    pipe([x + tx, height - 0.5, z], [x + tx, height + 1.2, z], 0.055, mat);
    for (const side of [-1, 1]) {
      box(
        x + side * 0.36 + tx,
        height - 0.25,
        z,
        0.18,
        1.13,
        0.34,
        failed ? dark : rescueOrange,
      );
    }
    box(x + 0.9, 1.14, z + 1.13, 0.76, 1.09, 0.59, darkRoof);
  }
  tower(7, 11.5, 7.2);
  tower(-29.8, -15.3, 9, scenario === "outage" || scenario === "quake");
  pipe([18.1, 4.54, -18.1], [18.1, 6.12, -18.1], 0.045, metal);
  put(
    new THREE.SphereGeometry(
      0.48,
      10,
      5,
      0,
      Math.PI * 2,
      Math.PI * 0.5,
      Math.PI * 0.5,
    ),
    white,
    18.1,
    6.14,
    -18.1,
    0.48,
    0,
    -0.53,
  );
  function tree(x, z, size) {
    pipe([x, 0.18, z], [x, size * 1.75, z], size * 0.13, wood, size * 0.075);
    for (let i = 0; i < 3; i++) {
      const geom = new THREE.IcosahedronGeometry(size * (0.7 + 0.11 * i), 0);
      geom.scale(1, 0.94 + random() * 0.3, 0.89);
      put(
        geom,
        foliage[Math.floor(random() * 4)],
        x + (random() - 0.5) * size * 1.05,
        size * (1.65 + random() * 0.8),
        z + (random() - 0.5) * size * 0.91,
        random(),
        random() * 3,
      );
    }
  }
  for (const x of [-39, -32, 38]) {
    for (let z = -29; z < 31; z += 5.9)
      if (!zs.some((v) => Math.abs(v - z) < 2.8))
        tree(x + random() * 0.7, z + random() * 0.8, 1.35 + random() * 0.75);
  }
  for (let x = -34; x < 37; x += 4.1)
    if (!xs.some((v) => Math.abs(v - x) < 2.9))
      tree(x, -31, 1.6 + random() * 0.65);
  for (const [x, z] of [
    [-18, 7],
    [-7, -15],
    [3, 6],
    [23, -1],
    [21, 22],
    [-6, 22],
    [32, -25],
    [-24, 17],
    [-7.7, -2],
  ])
    tree(x, z, 1.45 + random() * 0.4);
  function vehicle(x, z, yaw, mat) {
    const axleX = Math.cos(yaw),
      axleZ = -Math.sin(yaw),
      frontX = Math.sin(yaw),
      frontZ = Math.cos(yaw);
    box(x, 0.69, z, 1.32, 0.59, 2.86, mat, yaw);
    box(
      x - frontX * 0.17,
      1.18,
      z - frontZ * 0.17,
      1.15,
      0.46,
      1.51,
      glass,
      yaw,
    );
    box(x - frontX * 0.17, 1.43, z - frontZ * 0.17, 1.19, 0.09, 1.48, mat, yaw);
    for (const side of [-1, 1])
      for (const end of [-1, 1]) {
        const dx = axleX * side * 0.67 + frontX * end * 0.8,
          dz = axleZ * side * 0.67 + frontZ * end * 0.8;
        pipe(
          [x + dx - 0.07 * axleX, 0.46, z + dz - 0.07 * axleZ],
          [x + dx + 0.07 * axleX, 0.46, z + dz + 0.07 * axleZ],
          0.26,
          dark,
        );
      }
  }
  vehicle(-9.8, -1, 0.09, white);
  vehicle(25.8, 4, 0.05, red);
  vehicle(7, 24, 0.02, solar);
  vehicle(9.9, -9, Math.PI * 0.52, rescueOrange);
  vehicle(-24, 24.9, Math.PI * 0.48, white);
  // Poles and suspended power lines give the streets a human scale.
  const poleXs = [-32, -16, 0, 17, 32];
  poleXs.forEach((x, i) => {
    const lean = scenario === "quake" && i === 1 ? 1.35 : 0,
      top = 5.65;
    pipe([x, 0.1, 15], [x + lean, top, 15], 0.1, wood, 0.074);
    box(x + lean, top - 0.24, 15, 0.19, 0.14, 1.37, wood, 0, 0.06);
    if (i < poleXs.length - 1)
      for (const v of [-0.43, 0.43]) {
        pipe(
          [x + lean, top - 0.17, 15 + v],
          [(x + poleXs[i + 1]) / 2, top - 0.75, 15 + v],
          0.02,
          dark,
        );
        pipe(
          [(x + poleXs[i + 1]) / 2, top - 0.75, 15 + v],
          [poleXs[i + 1], top - 0.17, 15 + v],
          0.02,
          dark,
        );
      }
  });
  if (scenario === "quake") {
    for (let i = 0; i < 60; i++) {
      const x = -11 + (random() - 0.5) * 5.8,
        z = 1 + (random() - 0.5) * 5.4;
      box(
        x,
        0.22 + random() * 0.45,
        z,
        0.32 + random() * 1.45,
        0.22 + random() * 0.85,
        0.39 + random() * 1.02,
        i % 4 ? stone : exposed,
        random() * 3,
        random() * 0.54,
      );
    }
    for (const [x, z] of [
      [-11, 8],
      [8, -7],
      [24, 9],
    ]) {
      let xx = x,
        zz = z;
      for (let i = 0; i < 7; i++) {
        const nx = xx + (random() - 0.5) * 1.6,
          nz = zz + 0.35 + random();
        pipe([xx, 0.162, zz], [nx, 0.162, nz], 0.086, dark, 0.052);
        xx = nx;
        zz = nz;
      }
    }
  }
  if (scenario === "flood") {
    const pontoons = material("#ba522d");
    for (const s of [-1, 1]) {
      pipe(
        [-9.1 + s * 0.48, 0.85, 7.2],
        [-9.1 + s * 0.48, 0.87, 9.6],
        0.21,
        pontoons,
        0.17,
        9,
      );
    }
    box(-9.1, 0.78, 8.43, 0.86, 0.19, 2.55, dark);
    box(-9.1, 0.92, 8.49, 0.82, 0.11, 0.32, white);
    for (let i = 0; i < 10; i++) {
      const x = -25 + random() * 46,
        z = (random() > 0.5 ? 12 : -7) + (random() - 0.5) * 1.6;
      box(x, 0.68, z, 0.17, 0.12, 1.23 + random(), wood, random() * 3);
    }
  }
  for (const [mat, geometries] of batches) {
    const combined = mergeGeometries(geometries, false);
    geometries.forEach((g) => g.dispose());
    const mesh = new THREE.Mesh(combined, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return {
    group,
    dispose() {
      group.children.forEach((child) => child.geometry?.dispose());
      materials.forEach((m) => m.dispose());
      maps.forEach((m) => m.dispose());
    },
  };
}
~~~~

</details>

<details><summary>src/simulation/scenarios.js</summary>

[Open file](src/simulation/scenarios.js)

~~~~javascript
export const scenarios = [
  {
    id: "flood",
    title: "Flood rescue",
    region: "Kerala floodplain",
    latitude: 10.0224,
    longitude: 76.3089,
    description:
      "Floodwater has covered the access roads. Locate the resident sheltering on a rooftop.",
    conditions: "Flooded streets",
    network: "Intermittent",
    color: "#62d2f5",
  },
  {
    id: "quake",
    title: "Earthquake rescue",
    region: "Kathmandu valley",
    latitude: 27.7079,
    longitude: 85.3155,
    description:
      "Collapsed masonry blocks the roads. Establish a relay to reach a resident beside the rubble.",
    conditions: "Roads blocked",
    network: "Disrupted",
    color: "#ffbf72",
  },
  {
    id: "outage",
    title: "Network failure",
    region: "Western Ghats foothills",
    latitude: 12.4256,
    longitude: 75.7382,
    description:
      "The cellular tower is offline. Buffer a distress packet and forward it through the aircraft and ground node.",
    conditions: "Cell tower offline",
    network: "Unavailable",
    color: "#ae9aff",
  },
];

export const relayPosition = [7, 7.25, 11.5];
export const commandPosition = [19, 5.1, -16.6];
export const padPosition = [29.6, 1.18, -15];
export function personPosition(scenario) {
  if (scenario === "flood") return [-3.4, 7.42, 4.2];
  if (scenario === "quake") return [-12.2, 0.42, 5.2];
  return [-0.8, 0.45, 10.7];
}
~~~~

</details>

<details><summary>src/sos/Sos.jsx</summary>

[Open file](src/sos/Sos.jsx)

~~~~jsx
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
~~~~

</details>

<details><summary>src/sos/outbox.js</summary>

[Open file](src/sos/outbox.js)

~~~~javascript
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
~~~~

</details>

<details><summary>src/sos/sos.css</summary>

[Open file](src/sos/sos.css)

~~~~css
.sos-layout {
  display: grid;
  grid-template-columns: 1fr 1.15fr;
  gap: 18px;
}
.sos-field {
  padding: 16px;
  background: radial-gradient(ellipse at center, #253541, #101b24 68%);
}
.sos-field-top,
.sos-kicker,
.sos-phone-top,
.sos-phone-top span,
.sos-phone-brand,
.sos-phone-readout,
.sos-message-title,
.sos-step,
.sos-receipt div {
  display: flex;
  align-items: center;
  gap: 9px;
}
.sos-phone {
  position: relative;
  margin: 32px auto;
  width: min(245px, 95%);
  padding: 16px 14px;
  background: #10181f;
  border: 5px solid #4b5964;
  border-radius: 36px;
  box-shadow: 0 20px 35px #0009;
  text-align: center;
}
.sos-phone-top {
  justify-content: space-between;
  font-size: 11px;
}
.sos-phone-top i {
  height: 12px;
  width: 58px;
  background: black;
  border-radius: 9px;
}
.sos-phone-brand {
  justify-content: center;
  font-weight: bold;
  margin-top: 24px;
}
.sos-phone-caption,
.sos-phone-bottom {
  font-size: 12px;
  color: #b0bac4;
}
.sos-ring {
  display: grid;
  place-items: center;
  padding: 29px 0;
}
.sos-trigger {
  border-radius: 50%;
  width: 145px;
  height: 145px;
  justify-content: center;
  flex-direction: column;
  background: radial-gradient(circle at 35% 20%, #ff6c50, #c4312d 75%);
  border: 3px solid #ff8e66;
  box-shadow:
    0 0 0 9px #bb433825,
    0 0 0 17px #bb433816;
}
.sos-trigger b {
  font: 700 44px "Barlow Condensed";
}
.sos-trigger small {
  font-size: 10px;
}
.sos-phone-readout {
  background: #1b2834;
  text-align: left;
  padding: 9px;
  border-radius: 7px;
}
.sos-phone-readout span,
.sos-phone-readout strong,
.sos-step strong,
.sos-step small,
.sos-disclosure strong {
  display: block;
}
.sos-phone-readout span,
.sos-coords dt {
  font-size: 10px;
  color: #9badbb;
}
.sos-phone-bottom {
  margin-top: 15px;
}
.sos-home-bar {
  margin: 18px auto 0;
  width: 68px;
  height: 3px;
  background: #788693;
  border-radius: 3px;
}
.sos-console {
  display: grid;
  align-content: start;
  gap: 12px;
}
.sos-card h2 {
  font-size: 26px;
}
.sos-message {
  padding: 12px 0;
}
.sos-message p {
  margin: 4px 0;
}
.sos-steps {
  padding: 0;
}
.sos-step {
  padding: 9px 0;
  border-top: 1px solid var(--line);
}
.sos-step small {
  letter-spacing: 0;
  color: #adbdc9;
}
.sos-coords {
  display: flex;
  gap: 25px;
  margin: 15px 0;
}
.sos-disclosure {
  display: flex;
  align-items: flex-start;
  gap: 12px;
}
.sos-disclosure p {
  margin: 0;
}
.sos-disclosure svg {
  flex-shrink: 0;
  color: #ff965e;
}
.sos-error {
  color: #ffb5a5;
}
.sos-spin {
  animation: spin 1s linear infinite;
}
@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}
@media (max-width: 800px) {
  .sos-layout {
    grid-template-columns: 1fr;
  }
}
~~~~

</details>

<details><summary>src/style.css</summary>

[Open file](src/style.css)

~~~~css
@import "tailwindcss" source(none);
@source "./**/*.{js,jsx}";
@source "../index.html";
@import "@fontsource/inter/latin-400.css";
@import "@fontsource/inter/latin-600.css";
@import "@fontsource/barlow-condensed/latin-700.css";
@import "@fontsource/ibm-plex-mono/latin-500.css";
:root {
  color-scheme: dark;
  --orange: #ff773f;
  --panel: #111d26;
  --line: #293743;
  --muted: #a9b6c3;
  font-family: Inter, Arial, sans-serif;
  background: #091017;
  color: #f3f5f7;
}
* {
  box-sizing: border-box;
}
body {
  margin: 0;
}
a,
button,
select {
  transition:
    background 0.18s,
    color 0.18s,
    border-color 0.18s;
}
button,
select {
  cursor: pointer;
}
button,
.btn,
.actions a,
.hot {
  display: inline-flex;
  gap: 0.55rem;
  align-items: center;
  border: 1px solid #344553;
  border-radius: 6px;
  padding: 10px 16px;
  background: #15222d;
  color: white;
  font-weight: 600;
}
button:hover,
.btn:hover,
.actions a:hover {
  border-color: var(--orange);
  background: #223441;
}
button:disabled {
  opacity: 0.52;
  cursor: default;
}
a {
  text-decoration: none;
  color: inherit;
}
p {
  line-height: 1.65;
  color: var(--muted);
  margin: 0.45em 0 1em;
}
h1,
h2,
h3,
.brand {
  font-family: "Barlow Condensed", Impact, sans-serif;
  line-height: 1.06;
  font-weight: 700;
}
h1 {
  font-size: clamp(44px, 6vw, 76px);
}
h2 {
  font-size: 36px;
}
h3 {
  font-size: 25px;
}
small,
.tag,
.system,
.photo-caption,
.dl-kicker,
.sos-kicker {
  font:
    500 12px/1.4 "IBM Plex Mono",
    monospace;
  letter-spacing: 0.09em;
}
em {
  color: var(--orange);
  font-style: normal;
}
.top {
  height: 70px;
  padding: 0 max(4vw, calc((100vw - 1450px) / 2));
  display: flex;
  align-items: center;
  gap: 30px;
  background: #0e171f;
  border-bottom: 1px solid var(--line);
  position: relative;
  z-index: 4;
}
.brand {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 30px;
  letter-spacing: 0.015em;
  white-space: nowrap;
}
.brand span {
  background: var(--orange);
  border-radius: 6px;
  padding: 5px;
  color: #101820;
}
.top nav {
  display: flex;
  gap: 25px;
  height: 100%;
  align-items: stretch;
  margin: auto;
}
.top nav a {
  display: grid;
  align-items: center;
  font-size: 14px;
  color: #b0bdc9;
  border-bottom: 2px solid transparent;
}
.top nav a.active,
.top nav a:hover {
  color: white;
  border-color: var(--orange);
}
.sos-link-top,
.tag {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  border: 1px solid #8a4634;
  border-radius: 5px;
  background: #37221d;
  color: #ffa782;
  padding: 8px 13px;
}
.menu {
  display: none;
}
.frame,
footer {
  max-width: 1560px;
  padding: 0 4%;
  margin: auto;
}
.system,
.section-title,
.dl-page-heading,
.dl-toolbar,
.dl-viewbar,
.dl-index-heading,
.sos-card-header,
.sos-field-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
}
.system {
  padding: 14px 0;
  color: #96a5b4;
}
.system span,
.sos-card-header > div,
.sos-field-top span,
.dl-panel-title,
.dl-footnote,
.dl-camera-select {
  display: flex;
  align-items: center;
  gap: 8px;
}
.hero {
  position: relative;
  isolation: isolate;
  min-height: 425px;
  display: flex;
  align-items: center;
  padding: clamp(26px, 3.7vw, 65px);
  border: 1px solid #43515b;
  border-radius: 13px;
  overflow: hidden;
  background: #111b20 url("/images/rescue-flight.webp") 65% center/cover;
}
.hero:before {
  content: "";
  position: absolute;
  z-index: -1;
  inset: 0;
  background:
    linear-gradient(90deg, #070e15ee 0%, #0b1119c2 32%, transparent 70%),
    linear-gradient(0deg, #09101888, transparent 34%);
}
.hero-copy {
  max-width: 550px;
}
.hero-copy small,
.content > small,
.section-title small,
.dl-eyebrow,
.sos-kicker {
  color: #ffab81;
}
.hero-copy small {
  display: inline-flex;
  align-items: center;
  gap: 9px;
}
.hero-copy small i {
  width: 7px;
  height: 7px;
  background: #ff8a4c;
  border-radius: 50%;
  box-shadow: 0 0 12px #ff773f;
  animation: blink 2s infinite;
}
.hero h1 {
  margin: 14px 0;
  font-size: clamp(52px, 4.9vw, 80px);
  line-height: 0.96;
}
.hero p {
  max-width: 485px;
  font-size: 15px;
  color: #d4dce3;
}
.actions,
.dl-mode-switch,
.sos-actions {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}
.actions .hot,
.hot {
  background: var(--orange);
  border-color: var(--orange);
  color: #111820;
}
.photo-caption {
  position: absolute;
  bottom: 20px;
  right: 20px;
  display: flex;
  align-items: center;
  gap: 8px;
  background: #101922bb;
  padding: 7px 10px;
  color: #e6eff6;
}
.section-title {
  margin: 28px 0 14px;
}
.modules,
.flow {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 14px;
}
.modules a,
.flow article,
.panel,
.dl-details,
.dl-components,
.dl-view,
.sos-card,
.sos-field,
.sos-disclosure {
  background: linear-gradient(130deg, #16232e, #0e1820);
  border: 1px solid var(--line);
  border-radius: 10px;
}
.modules a,
.flow article,
.panel,
.dl-details,
.sos-card,
.sos-disclosure {
  padding: 21px;
  position: relative;
}
.modules a:hover {
  border-color: #cc7747;
  transform: translateY(-3px);
}
.modules svg,
.flow svg,
.dl-details svg {
  color: var(--orange);
  margin-bottom: 12px;
}
.modules .go {
  position: absolute;
  right: 15px;
  top: 18px;
  width: 16px;
}
.modules p,
.flow p {
  font-size: 14px;
  margin-bottom: 0;
}
.content {
  padding: 35px 0;
}
.content h2,
.content h1 {
  margin: 8px 0 20px;
}
.flow {
  margin: 18px 0;
}
.flow small {
  display: block;
  color: #b6c2ce;
  margin-bottom: 10px;
}
.flow article:not(:last-child):after {
  content: "";
  position: absolute;
  right: -15px;
  top: 35px;
  width: 15px;
  height: 2px;
  background: var(--orange);
  animation: blink 2s infinite;
}
footer {
  display: flex;
  align-items: center;
  gap: 20px;
  border-top: 1px solid var(--line);
  margin-top: 45px;
  padding-block: 25px;
  flex-wrap: wrap;
}
footer div {
  display: flex;
  gap: 15px;
  flex-wrap: wrap;
  font-size: 14px;
  color: var(--muted);
}
footer small {
  margin-left: auto;
  color: var(--muted);
}
.tag {
  padding: 4px 8px;
  font-size: 11px;
}
select,
input {
  background: #0b151e;
  border: 1px solid var(--line);
  border-radius: 4px;
  color: #eaf0f5;
  padding: 8px;
}
.split {
  display: grid;
  grid-template-columns: minmax(0, 2.4fr) minmax(245px, 1fr);
  gap: 16px;
}
.buttons {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
.stack {
  display: grid;
  gap: 9px;
  align-content: start;
}
.stage {
  height: clamp(350px, 55vh, 580px);
  background: #263741;
  border-radius: 8px;
  overflow: hidden;
}
.heading {
  margin: 18px 0;
}
.heading h1 {
  margin: 5px 0;
}
.panel h2 {
  font-size: 27px;
  margin-bottom: 14px;
}
.chosen,
.picked,
button.active {
  border-color: #ff854b;
  color: #ffae83;
}
.metrics {
  display: grid;
  grid-template-columns: repeat(6, 1fr);
  gap: 10px;
  margin: 15px 0;
}
.metrics strong {
  display: block;
  font-size: 26px;
}
.metrics div {
  border: 1px solid var(--line);
  background: var(--panel);
  padding: 12px;
  border-radius: 6px;
}
td,
th {
  text-align: left;
  padding: 9px 10px;
  border-bottom: 1px solid var(--line);
  font-size: 13px;
}
th {
  color: #aab9c6;
}
.scroll {
  overflow: auto;
}
.map {
  width: 100%;
  height: 290px;
  background: radial-gradient(ellipse at 65% 40%, #1c414a, #101e29);
}
.map circle {
  cursor: pointer;
}
.error {
  color: #ffaf84;
}
@keyframes blink {
  50% {
    opacity: 0.55;
  }
}
@media (max-width: 900px) {
  .menu {
    display: inline-flex;
    margin-left: auto;
    padding: 7px;
  }
  .top nav {
    display: none;
  }
  .top nav.open {
    position: absolute;
    top: 69px;
    left: 0;
    right: 0;
    display: grid;
    height: auto;
    background: #101b24;
    padding: 15px 4%;
    gap: 0;
  }
  .top nav a {
    padding: 10px;
  }
  .modules,
  .flow {
    grid-template-columns: 1fr 1fr;
  }
  .metrics {
    grid-template-columns: repeat(3, 1fr);
  }
  .split {
    grid-template-columns: 1fr;
  }
  .top {
    gap: 12px;
  }
}
@media (max-width: 620px) {
  .hero {
    padding: 190px 18px 24px;
    background-size: auto 270px;
    background-position: 72% top;
    background-repeat: no-repeat;
  }
  .hero:before {
    background: linear-gradient(0deg, #101920 48%, transparent 73%);
  }
  .hero h1 {
    font-size: 46px;
  }
  .photo-caption {
    top: 8px;
    bottom: auto;
    right: 8px;
    font-size: 9px;
  }
  .actions a {
    font-size: 13px;
    padding: 9px;
  }
  .system {
    font-size: 10px;
  }
  .flow article:after {
    display: none;
  }
  .modules,
  .flow {
    gap: 8px;
  }
  .modules a,
  .flow article,
  .panel {
    padding: 14px;
  }
  .modules h3 {
    font-size: 23px;
  }
  .section-title {
    margin-top: 20px;
  }
  .metrics div {
    padding: 8px;
    font-size: 12px;
  }
}
@media (prefers-reduced-motion: reduce) {
  *,
  *:before,
  *:after {
    animation-duration: 0.001ms !important;
    transition-duration: 0.001ms !important;
  }
}
~~~~

</details>

<details><summary>src/trainingApi.js</summary>

[Open file](src/trainingApi.js)

~~~~javascript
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
~~~~

</details>

<details><summary>backend/alerts.py</summary>

[Open file](backend/alerts.py)

~~~~python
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
~~~~

</details>

<details><summary>backend/app.py</summary>

[Open file](backend/app.py)

~~~~python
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
~~~~

</details>

<details><summary>backend/database.py</summary>

[Open file](backend/database.py)

~~~~python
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
~~~~

</details>

<details><summary>backend/helpers.py</summary>

[Open file](backend/helpers.py)

~~~~python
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
~~~~

</details>

<details><summary>tests/test_platform.py</summary>

[Open file](tests/test_platform.py)

~~~~python
"""Local integration checks. All coordinates are fixtures in a temporary database."""
import sys
import tempfile
import unittest
import uuid
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'backend'))
from app import create_app
from helpers import BURST_LIMIT


class PlatformTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.client = create_app({'TESTING': True, 'DATABASE': self.temp.name+'/test.sqlite3'}).test_client()
        device = self.client.post('/api/devices',json={'client_key':str(uuid.uuid4())}).get_json()
        self.headers = {'X-Device-Token':device['device_token']}
        self.report = {'latitude':10.0,'longitude':76.3,'source':'gps','request_id':str(uuid.uuid4())}

    def send(self):
        return self.client.post('/api/alerts',json=self.report,headers=self.headers)

    def test_permission_validation_and_retry(self):
        self.assertEqual(self.client.post('/api/alerts',json=self.report).status_code,401)
        first = self.send().get_json()['alert']
        retry = self.send().get_json()
        self.assertTrue(retry['duplicate'])
        self.assertEqual(first['id'],retry['alert']['id'])
        self.assertNotIn(first['id'], [a['id'] for a in self.client.get('/api/alerts').get_json()['alerts']])
        self.report['latitude'] = 91
        self.assertEqual(self.send().status_code,400)

    def test_repeated_reports_and_cancel(self):
        for _ in range(BURST_LIMIT+1):
            self.report['request_id'] = str(uuid.uuid4())
            result = self.send()
            self.assertIn(result.status_code,(200,201))
        self.assertTrue(result.get_json()['rate_limited'])
        alert = result.get_json()['alert']
        self.assertEqual(alert['verification'],'suspicious')
        self.assertGreater(alert['report_count'],1)
        result = self.client.post('/api/requests/'+self.report['request_id']+'/cancel',headers=self.headers)
        self.assertTrue(result.get_json()['cancelled'])
        self.assertEqual(self.send().status_code,409)

    def test_simulation_and_review(self):
        self.report['source'] = 'simulation'
        row = self.send().get_json()['alert']
        self.assertEqual(row['delivery'],'pending')
        response = self.client.patch('/api/alerts/'+row['id'],json={'delivery':'delivered','verification':'verified','status':'resolved'})
        self.assertEqual(response.get_json()['alert']['status'],'resolved')
        self.assertGreater(self.client.get('/api/stats').get_json()['resolved'],0)
        node = self.client.post('/api/nodes',json={'name':'Training node','type':'ground','latitude':10.0,'longitude':76.3},headers=self.headers)
        self.assertEqual(node.status_code,201)
        self.assertIn(node.get_json()['node']['id'],[n['id'] for n in self.client.get('/api/nodes').get_json()['nodes']])
~~~~

</details>

<details><summary>scripts/build-demo.mjs</summary>

[Open file](scripts/build-demo.mjs)

~~~~javascript
// Build a single HTML file for phones, direct file opening and GitHub Pages.
// Ordinary Vite builds keep the Flask API and lazy-loaded 3D code.
import { build } from "vite";
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
const root = process.cwd();
const result = await build({
  define: { "import.meta.env.VITE_TRAINING_EDITION": JSON.stringify("1") },
  plugins: [
    {
      name: "training-api",
      enforce: "pre",
      resolveId(id, importer) {
        if (importer?.startsWith(root) && /^\.\.?\/api(?:\.js)?$/.test(id))
          return resolve(root, "src/trainingApi.js");
      },
    },
  ],
  build: {
    write: false,
    copyPublicDir: false,
    cssCodeSplit: false,
    assetsInlineLimit: Infinity,
    rollupOptions: {
      input: "src/main.jsx",
      output: { format: "iife", inlineDynamicImports: true },
    },
  },
});
const out = result.output;
let js = out.find((x) => x.type === "chunk").code;
let css = String(out.find((x) => x.fileName.endsWith(".css")).source);
for (const [file, mime] of [
  ["/maps/world.svg", "image/svg+xml"],
  ["/maps/world.png", "image/png"],
  ["/images/rescue-flight.webp", "image/webp"],
]) {
  const data =
    "data:" +
    mime +
    ";base64," +
    (await readFile("public" + file)).toString("base64");
  js = js.replaceAll(file, data);
  css = css.replaceAll(file, data);
}
const html =
  '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>LIFE-LINK | Offline training</title><style>' +
  css +
  '</style></head><body><div id="root"></div><script>' +
  js.replace(/<\/script/gi, "<\\/script") +
  "</script></body></html>";
await writeFile("docs/index.html", html);
console.log(
  "Created docs/index.html (" +
    Math.ceil(Buffer.byteLength(html) / 1024) +
    " KiB)",
);
~~~~

</details>

<details><summary>scripts/readme-source.py</summary>

[Open file](scripts/readme-source.py)

~~~~python
"""Refresh the expandable code listings in README.md after editing the project."""
from pathlib import Path

root = Path(__file__).resolve().parents[1]
readme = root / "README.md"
marker = "<!-- GENERATED SOURCE LISTINGS -->"
intro = readme.read_text(encoding="utf-8").split(marker)[0].rstrip()
sections = [intro, marker, "## Source code"]
files = [root / "index.html", root / "package.json", root / "vite.config.js",
         root / "backend/requirements.txt"]
for folder in ["src", "backend", "tests", "scripts"]:
    base = root / folder
    # Backend has a local virtual environment; include only project-owned Python sources.
    paths = base.rglob("*") if folder == "src" else base.glob("*")
    files.extend(sorted(p for p in paths if p.is_file() and p.suffix in {".js",".jsx",".css",".py",".mjs"}))
languages = {".js":"javascript",".jsx":"jsx",".css":"css",".json":"json",".py":"python",".mjs":"javascript",".html":"html",".txt":"text"}
for path in files:
    name = path.relative_to(root).as_posix()
    sections.append(f"<details><summary>{name}</summary>\n\n[Open file]({name})\n\n~~~~{languages[path.suffix]}\n{path.read_text(encoding='utf-8').rstrip()}\n~~~~\n\n</details>")
readme.write_text("\n\n".join(sections)+"\n", encoding="utf-8")
~~~~

</details>
