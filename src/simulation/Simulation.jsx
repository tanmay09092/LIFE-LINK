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
