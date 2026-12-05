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
