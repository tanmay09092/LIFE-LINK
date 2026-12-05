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
