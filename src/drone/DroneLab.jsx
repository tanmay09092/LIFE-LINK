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
