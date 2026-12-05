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
