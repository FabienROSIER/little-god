import * as T from "three";
import { height, random } from "./world.ts";
import type { State, Person } from "./sim";
// One unit right-triangular prism, shared by every roof slope, awning and sail.
// The high edge is at local -X; reversing the yaw gives the other slope.
function wedgeGeometry() {
  const g = new T.BufferGeometry();
  g.setAttribute(
    "position",
    new T.Float32BufferAttribute(
      [
        -0.5, -0.5, 0.5, 0.5, -0.5, 0.5, -0.5, 0.5, 0.5, -0.5, -0.5, -0.5, 0.5,
        -0.5, -0.5, -0.5, 0.5, -0.5,
      ],
      3,
    ),
  );
  g.setIndex([
    0, 1, 2, 3, 5, 4, 0, 3, 4, 0, 4, 1, 0, 2, 5, 0, 5, 3, 1, 4, 5, 1, 5, 2,
  ]);
  const faces = g.toNonIndexed();
  faces.computeVertexNormals();
  return faces;
}
const shapes = {
  stone: new T.DodecahedronGeometry(0.5),
  ball: new T.IcosahedronGeometry(0.5, 1),
  box: new T.BoxGeometry(),
  pole: new T.CylinderGeometry(0.4, 0.5, 1, 7),
  fir: new T.ConeGeometry(0.5, 1, 8),
  wedge: wedgeGeometry(),
  light: new T.SphereGeometry(0.5, 6, 4),
  tile: new T.BoxGeometry(),
};
type Shape = keyof typeof shapes;
export function batch(scene: T.Object3D, limit: number) {
  const batches = new Map<Shape, T.InstancedMesh>(),
    o = new T.Object3D(),
    color = new T.Color();
  function put(
    shape: Shape,
    c: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h = w,
    d = w,
    ry = 0,
    rz = 0,
    rx = 0,
  ) {
    let m = batches.get(shape);
    if (!m) {
      const glow = shape === "light" || shape === "tile";
      m = new T.InstancedMesh(
        shapes[shape],
        glow
          ? new T.MeshBasicMaterial()
          : new T.MeshStandardMaterial({ flatShading: true }),
        limit,
      );
      m.count = 0;
      m.frustumCulled = false;
      m.castShadow = !glow;
      m.receiveShadow = true;
      scene.add(m);
      batches.set(shape, m);
    }
    if (m.count === limit) return;
    o.position.set(x, y, z);
    o.scale.set(w, h, d);
    o.rotation.set(rx, ry, rz);
    o.updateMatrix();
    m.setMatrixAt(m.count, o.matrix);
    m.setColorAt(m.count++, color.setHex(c));
  }
  return {
    put,
    reset() {
      for (const m of batches.values()) m.count = 0;
    },
    flush() {
      for (const m of batches.values()) {
        if (!m.count) continue;
        m.instanceMatrix.clearUpdateRanges();
        m.instanceMatrix.addUpdateRange(0, m.count * 16);
        m.instanceColor?.clearUpdateRanges();
        m.instanceColor?.addUpdateRange(0, m.count * 3);
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
      }
    },
  };
}
export function decorate(
  scene: T.Object3D,
  s: State,
  look: "islet" | "village" = "islet",
) {
  const { put, flush } = batch(scene, 2600),
    r = { rng: s.seed },
    rnd = () => random(r);
  for (let i = 0; i < 1450; i++) {
    const x = rnd() * 22 - 11,
      z = rnd() * 20 - 10,
      y = height(s.seed, x, z);
    if (y < -0.12 || y > 3.9) continue;
    if (y < 0.55 || y > 1.6) {
      if (rnd() < 0.48) {
        let a = 0.08 + rnd() ** 3 * 0.55;
        put(
          "stone",
          y < 0.45 ? 0xd4ad77 : 0x81766b,
          x,
          y,
          z,
          a,
          a * 0.77,
          a * 0.83,
          x,
        );
      }
      continue;
    }
    if (Math.hypot(x, z - 1) < 3) continue;
    put(
      "fir",
      rnd() < 0.5 ? 0x9acf3d : 0x5da43c,
      x,
      y + 0.055,
      z,
      0.09,
      0.19,
      0.09,
      z,
      x * 0.04,
    );
    if (i % 6 === 0)
      put(
        "stone",
        [0xffd535, 0xfffcde, 0xff8274][(i % 7) % 3],
        x,
        y + 0.14,
        z,
        0.088,
      );
  }
  const courtStart = 33,
    courtColumns = 5,
    courtRows = 6,
    clay = [0xcd936d, 0xbf805e, 0xdd9f77],
    lime = [0xdccfb2, 0xcbbd9e, 0xe6d8bc],
    slate = [0xaeb4a4, 0x929e94, 0xbfc2ac],
    curve = [0.38, 0.51, 0.56, 0.56, 0.51, 0.38];
  for (let i = 0; i < 115; i++) {
    const jitter = rnd() - 0.5;
    const slot = i - courtStart;
    // The real couriers unload here, between z=1.6 and z=2.65. Widen
    // this stretch of the path with the same stones, not an imaginary store.
    if (slot >= 0 && slot < courtColumns * courtRows) {
      const row = Math.floor(slot / courtColumns),
        column = slot % courtColumns,
        end = row === 0 || row === courtRows - 1,
        span = look === "village" ? curve[row] : end ? 0.47 : 0.54,
        x = (column - 2) * span + jitter * 0.12,
        z = 1.27 + row * 0.34 + jitter * 0.07;
      // The terracotta rim belongs to the paving, not to an interactive
      // building. It stays visible with couriers gathered in the centre.
      const border =
        column === 0 || column === courtColumns - 1 || (end && column !== 2);
      const paving = look === "village" ? (border ? clay : lime) : slate;
      put(
        "stone",
        end && column === 2 ? 0xcbbd9a : paving[i % 3],
        x,
        height(s.seed, x, z) + 0.016,
        z,
        0.57 + jitter * 0.08,
        0.048,
        0.39,
        jitter * 0.35,
      );
    } else {
      const z = -1 + i * 0.068,
        x = 0.42 * Math.sin(z * 1.25) + jitter * 0.8;
      put(
        "stone",
        i % 3 ? 0xe1b473 : 0xf2cc88,
        x,
        height(s.seed, x, z) + 0.012,
        z,
        0.34,
        0.045,
        0.29,
        x,
      );
    }
  }
  flush();
}
const brown = 0x61352c,
  cream = 0xffe4ad;
type Put = ReturnType<typeof batch>["put"];
const cottages = [
  { wash: 0xf0d4a3, roof: 0xb9573e, shade: 0x8e4639, ridge: 0xe59a6e, shutter: 0x2d6872 },
  { wash: 0xe6c6a4, roof: 0xc4764c, shade: 0xa4553c, ridge: 0xecaa7a, shutter: 0x3c7069 },
  { wash: 0xf0ddbb, roof: 0xaa5446, shade: 0x864238, ridge: 0xd9896b, shutter: 0x326875 },
] as const;

function cottage(
  part: Put,
  variant: number,
  tier: number,
  complete: boolean,
  t: number,
  night: boolean,
  snow: boolean,
  mini: boolean,
) {
  const c = cottages[variant],
    timber = 0x654737,
    door = variant === 1 ? 0.24 : -0.24;
  part("box", 0x9b8973, 0, 0.09, 0, 1.7, 0.28, 1.37);
  part("box", c.wash, 0, 0.57, 0, 1.49, 0.83, 1.18);
  // One pronounced, shadowed eave; warm tile on the visible pan, deeper clay behind.
  part("box", timber, 0, 0.976, 0, 1.89, 0.12, 1.52);
  part("wedge", snow ? 0xf5f2e5 : c.roof, 0, 1.32, 0.355, 0.84, 0.64, 1.99, -Math.PI / 2);
  part("wedge", snow ? 0xdfe7e0 : c.shade, 0, 1.32, -0.408, 0.69, 0.64, 1.99, Math.PI / 2);
  part("box", snow ? 0xffffff : c.ridge, 0, 1.64, -0.063, 2, 0.085, 0.15);
  // Chunky limestone chimney, on the side opposite the main window.
  const flue = variant === 1 ? 0.54 : -0.54;
  part("box", c.wash, flue, 1.57, -0.24, 0.29, 0.76, 0.28);
  part("box", 0x784c38, flue, 1.965, -0.24, 0.37, 0.11, 0.34);
  part("box", timber, door, 0.495, 0.612, 0.4, 0.76, 0.09);
  part("box", 0xd9b78c, door, 0.14, 0.76, tier >= 3 ? 0.89 : 0.57, 0.2, 0.31);
  // Painted shutters form one legible opening rather than a row of tiny square panes.
  const window = -door * 1.6;
  part("box", c.shutter, window, 0.635, 0.61, 0.49, 0.4, 0.07);
  if (!mini || night)
    part(night ? "tile" : "box", night ? 0xffcb71 : 0x344953, window, 0.64, 0.652, 0.235, 0.29, 0.034);
  if (!mini) {
    part("box", 0x98633e, door, 0.49, 0.66, 0.24, 0.61, 0.03);
    part("box", c.shutter, window > 0 ? 0.748 : -0.748, 0.65, -0.1, 0.055, 0.31, 0.35);
  }
  if (tier >= 2) {
    const deep = tier >= 3;
    part("wedge", c.shutter, door, 0.99, deep ? 0.84 : 0.75, deep ? 0.6 : 0.34, 0.19, 0.86, -Math.PI / 2);
    if (deep && !mini)
      for (const side of [-1, 1])
        part("box", timber, door + side * 0.36, 0.56, 1.08, 0.08, 0.81, 0.08);
  }
  if (complete && !mini)
    for (let j = 0; j < 2; j++) {
      const u = (t * 0.35 + j / 2 + variant * 0.27) % 1;
      const puff = 0.17 * Math.sin(Math.PI * u);
      part("ball", 0xeee7d9, flue + 0.38 * u, 2.03 + 0.84 * u, -0.24, puff);
    }
}

// Use visibly different silhouettes instead of shrinking a finished house.
// This is visual only: the simulation still decides when a home can be used.
function buildingFrame(
  part: Put,
  variant: number,
  progress: number,
  snow: boolean,
  mini: boolean,
) {
  const timber = 0x855b3f,
    sawn = 0xc98e56,
    footing = snow ? 0xc2c9ba : 0x9b8973;
  part("box", footing, 0, 0.09, 0, 1.7, 0.28, 1.37);
  // A pair of beams on the slab makes even a new site read as construction.
  part("box", sawn, -0.32, 0.25, 0.2, 0.79, 0.09, 0.18);
  if (!mini) part("box", timber, -0.32, 0.25, 0.39, 0.77, 0.09, 0.14);
  if (progress < 0.25) {
    for (const x of [-0.62, 0.62])
      part("box", timber, x, 0.24, -0.46, 0.16, 0.32, 0.17);
    return;
  }
  const top = Math.min(0.94, 0.38 + progress * 0.78);
  const postHeight = top - 0.18;
  for (const x of [-0.64, 0.64]) {
    for (const z of [-0.45, 0.45])
      part("box", timber, x, 0.18 + postHeight / 2, z, 0.15, postHeight, 0.16);
    part("box", sawn, x, top, 0, 0.19, 0.11, 1.07);
  }
  // An open front keeps the frame distinct from the walls of an inhabited home.
  part("box", timber, 0, top, 0.45, 1.46, 0.1, 0.13);
  if (!mini) part("box", sawn, -0.43, 0.45, 0.47, 0.09, 0.51, 0.1, 0, -0.65);
  if (progress >= 0.78) {
    const clay = snow ? 0xdfe7e0 : cottages[variant].shade;
    // Leave the front clear and show only the rear slope while tiling.
    part("wedge", clay, 0, 1.25, -0.41, 0.7, 0.56, 1.96, Math.PI / 2);
    part("box", sawn, 0, 1.51, -0.08, 1.88, 0.1, 0.13);
  }
}

function cottageScaffold(part: Put, mini: boolean) {
  const wood = 0x98603f,
    plank = 0xd5a36d;
  for (const x of [-0.76, 0.76])
    part("box", wood, x, 0.65, 0.91, 0.11, 1.27, 0.12);
  part("box", plank, 0, 0.79, 0.86, 1.65, 0.085, 0.31);
  part("box", wood, 0, 1.11, 0.92, 1.64, 0.07, 0.085);
  if (!mini) part("box", wood, 0.4, 0.41, 0.92, 0.085, 0.73, 0.09, 0, 0.64);
}

function sanctuary(
  part: Put,
  t: number,
  crowned: boolean,
  night: boolean,
  snow: boolean,
  mini: boolean,
  votiveBelfry: boolean,
) {
  const sandstone = 0xe4c898,
    aged = 0xa88968,
    lapis = 0x236f73,
    brass = 0xd49a4e;
  // An open, four-sided solar gate, deliberately not a taller version of a house.
  part("box", aged, 0, 0.08, 0, 1.84, 0.28, 1.43);
  part("box", sandstone, 0, 0.25, -0.03, 1.67, 0.16, 1.27);
  part("box", sandstone, 0, 0.12, 0.72, 0.88, 0.18, 0.35);
  for (const x of [-0.59, 0.59]) {
    part("box", lapis, x, 0.42, 0, 0.42, 0.21, 0.91);
    for (const z of [-0.31, 0.31])
      part("box", sandstone, x, 1.17, z, 0.245, 1.43, 0.26);
    part("box", brass, x, 1.86, 0, 0.4, 0.17, 0.88);
    if (!mini) part("box", lapis, x, 1.19, 0.448, 0.09, 1.01, 0.04);
  }
  part("box", lapis, 0, 2.01, 0, 1.86, 0.22, 1.01);
  // Two limestone half-pediments make the open shrine distinct from the cottages.
  for (const side of [-1, 1])
    part(
      "wedge",
      snow ? 0xecf5e9 : sandstone,
      side * 0.43,
      2.31,
      0,
      0.86,
      0.4,
      0.9,
      side === 1 ? 0 : Math.PI,
    );
  if (votiveBelfry) {
    // Settled Opale already has a sanctuary. Its bellcote replaces the sun.
    for (const side of [-1, 1]) {
      part("box", sandstone, side * 0.44, 2.76, 0, 0.21, 0.91, 0.39);
      part(
        "wedge",
        snow ? 0xecf5e9 : 0x327798,
        side * 0.31,
        3.35,
        0,
        0.62,
        0.28,
        0.56,
        side === 1 ? 0 : Math.PI,
      );
    }
    part("box", sandstone, 0, 3.205, 0, 1.19, 0.14, 0.46);
    part("box", aged, 0, 3.09, 0, 0.08, 0.16, 0.12);
    part("stone", brass, 0, 2.88, 0, 0.46, 0.45, 0.36);
    part("box", brass, 0, 2.66, 0, 0.49, 0.1, 0.37);
    // Keep an amber reflection legible at phone scale within the aperture.
    part("light", 0xffce73, 0, 2.83, 0.14, 0.34, 0.33, 0.13);
  } else {
    part("stone", brass, 0, 2.82, 0, 0.91, 0.9, 0.34);
    for (const z of [-0.137, 0.137])
      part("light", 0xffda7a, 0, 2.82, z, 0.61, 0.58, 0.14);
    for (let j = 0; j < 8; j++) {
      if (j === 6) continue; // the lower ray is the stone support
      const angle = (j * Math.PI) / 4;
      part(
        "box",
        brass,
        0.53 * Math.cos(angle),
        2.82 + 0.53 * Math.sin(angle),
        0,
        0.235,
        0.095,
        0.115,
        0,
        angle,
      );
    }
  }
  if (!mini) {
    part("box", aged, 0, 0.43, 0.04, 0.54, 0.23, 0.43);
    part("box", lapis, 0, 0.58, 0.04, 0.65, 0.09, 0.5);
    part(night ? "light" : "stone", 0xf3b665, 0, 0.73, 0.04, 0.22, 0.29, 0.22);
  }
  if (crowned) {
    const base = 3.74 + 0.07 * Math.sin(t * 2);
    for (let j = 0; j < 12; j++) {
      const angle = t * 0.6 + (j * Math.PI) / 6,
        x = 0.64 * Math.cos(angle),
        z = 0.64 * Math.sin(angle);
      part("tile", 0xffd961, x, base, z, 0.15, 0.17, 0.39, -angle);
      if (j % 2 === 0) {
        part("fir", 0xffb226, x, base + 0.2, z, 0.42, 0.47, 0.42);
        if (!mini) part("light", 0xffffcf, x, base + 0.44, z, 0.14, 0.1, 0.14);
      }
    }
  }
}

function quayApproach(seed: number, coast: number) {
  const start = 6.67,
    fromX = 0.42 * Math.sin(start * 1.25);
  const step = (coast - 0.51 - start) / 6;
  if (step <= 0.04) return [];
  return Array.from({ length: 6 }, (_, index) => {
    const progress = (index + 0.5) / 6;
    const x = fromX * (1 - progress),
      z = start + (index + 0.5) * step;
    return {
      x,
      y: height(seed, x, z) + 0.027,
      z,
      width: 0.79 + 0.29 * progress,
      depth: step + 0.022,
    };
  });
}

function harbor(
  add: Put,
  coast: number,
  t: number,
  night: boolean,
  mini: boolean,
  approach: ReturnType<typeof quayApproach>,
) {
  const wood = 0x956847,
    pale = 0xbc8b5d,
    tar = 0x615044;
  // Follow the existing south-beach approach. The widened head faces the mooring.
  if (mini) {
    add("box", wood, 0, 0.25, coast + 0.73, 1.17, 0.18, 2.61);
    add("box", pale, 0.16, 0.33, coast + 1.82, 1.49, 0.09, 0.42);
  } else {
    // Connect the existing gravel path to the planks with limestone treads.
    for (const [i, step] of approach.entries())
      add(
        "box",
        i % 2 ? 0xc3ac82 : 0xd1bb93,
        step.x,
        step.y,
        step.z,
        step.width,
        0.105,
        step.depth,
      );
    add("box", tar, 0, 0.16, coast + 0.73, 0.94, 0.17, 2.59);
    for (let j = 0; j < 12; j++) {
      const head = j >= 10;
      add(
        "box",
        j % 3 ? pale : 0xac7a53,
        head ? 0.15 : 0,
        0.26,
        coast - 0.48 + j * 0.22,
        head ? 1.48 : 1.17,
        0.16,
        0.2,
      );
    }
  }
  for (let j = 0; j < 3; j++) {
    for (const side of [-1, 1]) {
      const x = side === 1 && j === 2 ? 0.83 : side * 0.54,
        z = coast - 0.39 + j * 1.14;
      add("pole", tar, x, 0.16, z, 0.14, 0.88, 0.14);
      if (!mini && j !== 1)
        add("pole", 0xe4c593, x, 0.59, z, 0.145, 0.12, 0.145);
    }
  }
  if (night)
    add("light", 0xffc974, -0.54, 0.69, coast + 1.89, 0.17, 0.23, 0.17);
  const y = 0.19 + 0.038 * Math.sin(2 * t),
    z = coast + 1;
  add("stone", tar, 1.25, y, z, 0.88, 0.56, 2.08);
  add("stone", 0x427b79, 1.25, y + 0.115, z, 0.85, 0.3, 2.01);
  if (!mini)
    add("box", pale, 0.98, 0.38, coast + 1.72, 0.63, 0.075, 0.24, 0, 0.14);
  const mx = 1.12,
    mz = z + 0.055,
    yaw = 0.93,
    dx = Math.cos(yaw),
    dz = -Math.sin(yaw);
  add("pole", tar, mx, y + 1.0, mz, 0.085, 1.92, 0.085);
  // The service boat is at the quay. Active fleets raise their own sails.
  add(
    "box",
    0xffebbd,
    mx + dx * 0.32,
    y + 0.75,
    mz + dz * 0.32,
    0.75,
    0.13,
    0.13,
    yaw,
  );
  add("wedge", 0xe9a64a, mx + 0.17, y + 1.88, mz, 0.34, 0.16, 0.04);
}

function openedCommercialQuay(s: State) {
  const r = s.realm;
  return !!r && s.level >= 4 && r.lands.some((port) =>
    port.id > 0 && port.known && port.route &&
    (port.owner === 0 || (port.owner > 0 && r.pacts.includes(port.owner))));
}

function tradeShelterSite(seed: number, coast: number) {
  // A removable shade on the beach, beside the way to the quay, not a second pier.
  const x = -1.65;
  let z = coast - 1.12;
  while (z > coast - 2.4 && height(seed, x, z) < 0.25) z -= 0.12;
  const terrain = [-0.59, 0.59].flatMap((side) =>
    [-0.38, 0.38].map((depth) => height(seed, x + side, z + depth)));
  const low = Math.min(...terrain),
    floor = Math.max(...terrain) + 0.055;
  return { x, z, low, floor };
}

function tradeShelter(put: Put, site: ReturnType<typeof tradeShelterSite>) {
  const { x, z, low, floor } = site;
  put("box", 0x9b8e73, x, (floor + low) / 2 - 0.035, z, 1.63,
    floor - low + 0.15, 1.22);
  for (const side of [-0.68, 0.68]) for (const depth of [-0.45, 0.45]) {
    const h = depth < 0 ? 1.27 : 1.07;
    put("box", 0x75543a, x + side, floor + h / 2 + 0.025, z + depth, 0.155, h, 0.16);
  }
  put("wedge", 0x4c918d, x, floor + 1.23, z, 1.50, 0.34, 1.88, -Math.PI / 2);
  put("box", 0xc3bb95, x, floor + 1.085, z + 0.73, 1.87, 0.10, 0.12);
  // An empty staging bench does not promise a cargo already delivered.
  put("box", 0x976f4d, x, floor + 0.44, z - 0.16, 1.23, 0.13, 0.35);
}

// A pruned, spreading orchard tree. Its crown marks the food site even when
// the villagers have picked it clean; fruit, not tree size, shows ripeness.
function fruitTree(
  put: Put,
  x: number,
  y: number,
  z: number,
  a: number,
  stock: number,
  sway: number,
  snow: boolean,
  mini: boolean,
) {
  const wood = 0x684d3c,
    branch = 0x856347;
  if (mini) {
    // At map scale the fork and individual fruit would be subpixel. Reuse
    // existing batches and keep all orchards to three instances or fewer.
    put("box", wood, x, y + 0.33 * a, z, 0.23 * a, 0.69 * a, 0.23 * a);
    put(
      "stone",
      snow ? 0xd5e4d7 : 0x7d9952,
      x,
      y + 0.91 * a,
      z,
      1.94 * a,
      0.75 * a,
      1.41 * a,
      0.08,
    );
    if (stock >= 1)
      put(
        "fir",
        0xf2a342,
        x - 0.31 * a,
        y + 0.84 * a,
        z + 0.58 * a,
        0.39 * a,
        0.31 * a,
        0.33 * a,
        0,
        Math.PI,
      );
    return;
  }
  put("pole", wood, x, y + 0.3 * a, z, 0.29 * a, 0.65 * a, 0.27 * a);
  for (const side of [-1, 1]) {
    put(
      "pole",
      branch,
      x + side * 0.2 * a,
      y + 0.57 * a,
      z,
      0.16 * a,
      0.63 * a,
      0.17 * a,
      0,
      -side * 0.72,
    );
  }
  const crownX = x + sway * a * 0.42;
  put(
    "stone",
    snow ? 0x52796b : 0x3f7850,
    crownX - 0.43 * a,
    y + 0.9 * a,
    z + 0.13 * a,
    1.05 * a,
    0.62 * a,
    1.0 * a,
    0.17,
  );
  put(
    "stone",
    snow ? 0x91ad97 : 0x669350,
    crownX + 0.4 * a,
    y + 0.93 * a,
    z + 0.05 * a,
    1.1 * a,
    0.66 * a,
    0.98 * a,
    -0.16,
  );
  put(
    "stone",
    snow ? 0xe9f0e2 : 0x93af60,
    crownX - 0.03 * a,
    y + 1.05 * a,
    z - 0.24 * a,
    1.15 * a,
    0.56 * a,
    1.01 * a,
    -0.12,
  );

  // The three exposed positions read from different orbit angles; an empty
  // tree never suggests a harvest, including in the low-detail archipelago.
  const ripe = stock >= 7 ? 3 : stock >= 3 ? 2 : stock >= 1 ? 1 : 0;
  if (ripe >= 1)
    put(
      "ball",
      0xf2a342,
      crownX - 0.38 * a,
      y + 0.81 * a,
      z + 0.54 * a,
      0.3 * a,
    );
  if (ripe >= 2)
    put(
      "ball",
      0xdc6942,
      crownX + 0.7 * a,
      y + 0.98 * a,
      z + 0.36 * a,
      0.3 * a,
    );
  if (ripe >= 3)
    put(
      "ball",
      0xf0a34c,
      crownX + 0.08 * a,
      y + 1.03 * a,
      z - 0.66 * a,
      0.31 * a,
    );
}

export function models(scene: T.Object3D) {
  const b = batch(scene, 1450),
    add = b.put;
  const reducedMotion = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)");
  const poses = new WeakMap<
    Person,
    { x: number; z: number; yaw: number; stride: number }
  >();
  let windmill = 0,
    last = 0,
    coastSeed: number | undefined,
    coast = 6,
    approach: ReturnType<typeof quayApproach> = [],
    shelterSite: ReturnType<typeof tradeShelterSite> | undefined;
  return (
    s: State,
    t: number,
    night: boolean,
    dt: number,
    snow = false,
    miniature = false,
    limestoneFlank = false,
    votiveBelfry = false,
    prairieMill = false,
    basaltFlank = false,
    umbrellaPines = false,
  ) => {
    windmill += (t - last) * ((s.surge ?? 0) > s.t ? 4 : 0.84);
    last = t;
    b.reset();
    // Flames remain a readable marker for actual burning sites.
    const flameTime = reducedMotion?.matches ? 0 : 11 * t;
    s.sites.forEach((v, i) => {
      let { x, z, kind, stock, tier } = v;
      let y = height(s.seed, x, z);
      if (v.cinder && v.ash) {
        // Low, matte, broken furrows: a visibly inert plot before the rain.
        for (let row = -1; row <= 1; row++) {
          const u = x + row * 0.53;
          for (let j = -2; j <= 2; j++) {
            const w = z + j * 0.39;
            const y = height(s.seed, u, w);
            add(
              "stone", (row + j) % 2 ? 0x383947 : 0x746570,
              u, y + 0.09, w, 0.46, 0.15, 0.53, 0.13 * (row - j),
            );
          }
        }
        return;
      }
      if ((v.ruinsUntil ?? 0) > s.t && !v.fire) {
        for (let j = 0; j < 12; j++)
          add(
            "stone",
            j % 3 ? 0x766256 : 0x432d29,
            x + 0.68 * Math.cos(j * 2.4),
            y + 0.12,
            z + 0.47 * Math.sin(j * 2.4),
            0.52,
            0.27 + (0.38 * (j % 3)) / 2,
            0.47,
            j,
          );
        for (let f of [-1, 1])
          add("box", brown, x + 0.25 * f, y + 0.31, z, 0.14, 0.21, 1.56, f);
        return;
      }
      const k = 0.7 + ((i * 37) % 31) * 0.014,
        sway = 0.048 * Math.sin(t * 1.8 + i);
      if (kind === "Verger") {
        if (stock < 0) return;
        fruitTree(add, x, y, z, k * v.built, stock, sway, snow, miniature);
      } else if (kind === "Arbre") {
        if (stock < 1 && !v.fire) {
          if (stock >= 0) add("pole", brown, x, y, z, 0.22, 0.38, 0.22);
          return;
        }
        let a = k * Math.min(1, 0.55 + stock / 10) * v.built;
        const umbrella = umbrellaPines && i % 3 !== 0;
        if (miniature) {
          add(
            i % 3 ? "stone" : "fir",
            umbrella ? 0x497f4b : snow ? 0xd4eaf3 : i % 2 ? 0x318647 : 0x65b431,
            x,
            y + (umbrella ? 1.4 : 0.98) * a,
            z,
            (umbrella ? 1.87 : 1.42) * a,
            (umbrella ? 0.59 : 1.76) * a,
            (umbrella ? 1.68 : 1.4) * a,
            i,
          );
          return;
        }
        add("pole", brown, x, y + (umbrella ? 0.67 : 0.45) * a, z, 0.21 * a, (umbrella ? 1.42 : 1) * a, 0.21 * a, 0, sway);
        if (umbrella) {
          // A shallow crown on the existing harvestable tree, not extra detail.
          add("stone", 0x356b4d, x + sway, y + 1.42 * a, z, 1.87 * a, 0.59 * a, 1.68 * a, i);
          add("stone", 0x67a451, x + 0.17 * a + sway, y + 1.63 * a, z - 0.11 * a, 1.45 * a, 0.4 * a, 1.31 * a, i + 0.4);
        } else if (i % 3 === 0) {
          for (let j = 0; j < 3; j++)
            add(
              "fir",
              snow
                ? [0x28645d, 0x67969c, 0xf5ffff][j]
                : [0x126154, 0x218160, 0x52a950][j],
              x + sway,
              y + (0.82 + 0.41 * j) * a,
              z,
              (1.24 - j * 0.23) * a,
              1.22 * a,
              (1.24 - j * 0.23) * a,
              i,
            );
        } else {
          const shade =
            i % 5 === 1
              ? [0xe47629, 0xffad29, 0xffce42]
              : i % 4
                ? [0x298043, 0x57ae38, 0x93c934]
                : [0x177665, 0x289951, 0x56b647];
          for (let j = 0; j < 3; j++)
            add(
              "stone",
              snow && j === 2 ? 0xe9fcff : shade[j],
              x + (j === 2 ? 0 : j ? 0.29 : -0.24) * a + sway,
              y + (1 + j * 0.21) * a,
              z + Math.sin(j * 4) * 0.21,
              0.98 * a,
              1.02 * a,
              0.95 * a,
              i + j,
            );
        }
      } else if (kind === "Roche") {
        if (stock < 1) return;
        if (basaltFlank && !miniature) {
          // Cool basalt columns replace the two visible meshes of a real deposit.
          add("pole", 0x666270, x - 0.13, y + 0.4, z, 0.55, 0.88, 0.54, i * 0.41, 0.06);
          add("pole", 0x898181, x + 0.24, y + 0.24, z - 0.13, 0.48, 0.54, 0.47, i * 0.41, -0.07);
          return;
        }
        if (limestoneFlank && x < 0) {
          // Falaises already puts its real rock deposits on the western flank.
          // Keep the two existing instances, but shape them as exposed strata.
          const yaw = -0.26 + 0.22 * Math.sin(i * 3.1);
          add(
            "stone",
            0x8a8176,
            x,
            y + 0.24 * k,
            z,
            1.78 * k,
            0.66 * k,
            0.99 * k,
            yaw,
          );
          add(
            "stone",
            0xc9bb9e,
            x + ((i % 3) - 1) * 0.065 * k,
            y + 0.61 * k,
            z - 0.07 * k,
            1.43 * k,
            0.27 * k,
            0.78 * k,
            yaw,
          );
          return;
        }
        add("stone", 0x716979, x, y + 0.21, z, k, k * 0.87, k, i, 0.24);
        add(
          "stone",
          0xa59d92,
          x + 0.27,
          y + 0.15,
          z + 0.21,
          0.6,
          0.54,
          0.67,
          i,
        );
      } else if (kind === "Champ") {
        // A limestone tower and blue slate cap separate the working mill from red cottage roofs.
        const edge = prairieMill && !miniature;
        const mx = x + (edge ? -0.98 : x >= 0 ? -0.58 : 0.58),
          mz = z + (edge ? 0.2 : -0.43),
          ground = height(s.seed, mx, mz),
          a = v.built,
          bladeY = ground + 1.6 * a,
          bladeZ = mz + 0.52;
        add("pole", cream, mx, ground + 0.93 * a, mz, 0.79, 1.86 * a, 0.79);
        add("fir", snow ? 0xc2d5d5 : 0x366274, mx, ground + 2.08 * a, mz, 0.99, 0.82 * a, 0.99);
        add("box", brown, mx, bladeY, bladeZ + 0.025, 0.23 * a, 0.23 * a, 0.16);
        for (let j = 0; j < 4; j++) {
          const r = windmill + Math.PI * 0.19 + (j * Math.PI) / 2,
            c = Math.cos(r), d = Math.sin(r);
          // Full-size flax sails stand out when the mill is only a dozen pixels across.
          add("box", brown, mx + c * 0.42 * a, bladeY + d * 0.42 * a,
            bladeZ, 1.02 * a, 0.089 * a, 0.084, 0, r);
          add("box", 0xf6e5b3, mx + (c * 0.71 - d * 0.10) * a, bladeY + (d * 0.71 + c * 0.10) * a,
            bladeZ + 0.043, 0.63 * a, 0.31 * a, 0.059, 0, r);
        }
        // Five broad contrasting furrows remain readable from the archipelago camera.
        add("box", 0x935835, x, y + 0.075, z, 1.8, 0.19, 1.6);
        for (let j = 0; j < 5; j++)
          add("box", s.dry ? 0xbf8039 : j % 2 ? 0xd29b43 : 0xeabe55,
            x + (j - 2) * 0.33, y + 0.155 + 0.17 * a, z,
            0.23, a * 0.34, j % 2 ? 1.36 : 1.44);
      } else {
        const shrine = kind === "Sanctuaire";
        const upgrade = !shrine && tier > 1 && v.built < 1;
        const displayTier = upgrade ? tier - 1 : tier;
        const a = shrine
          ? v.built * (1.47 + 0.13 * (s.level - 3))
          : 0.84 + displayTier * 0.065;
        // A small fixed turn gives the façades the direction of their common square.
        const facing = shrine ? 0 : Math.max(-0.2, Math.min(0.2,
          0.255 * Math.atan2(-x, Math.max(2, 2 - z))));
        const cos = Math.cos(facing), sin = Math.sin(facing);
        const part: Put = (
          m,
          c,
          u,
          h,
          w,
          W,
          H = W,
          D = W,
          yaw = 0,
          roll = 0,
          pitch = 0,
        ) => add(m, c, x + u * cos + w * sin, y + h * a, z + w * cos - u * sin,
          W, H * a, D, yaw + facing, roll, pitch);
        if (shrine)
          sanctuary(part, t, !!s.crowned, night, snow, miniature, votiveBelfry);
        else {
          const variant =
            Math.abs(Math.round(x * 11) + Math.round(z * 7)) % cottages.length;
          if (v.built < 1 && !upgrade) {
            buildingFrame(part, variant, v.built, snow, miniature);
          } else {
            cottage(
              part,
              variant,
              displayTier,
              !upgrade,
              t,
              night,
              snow,
              miniature,
            );
            if (upgrade) cottageScaffold(part, miniature);
          }
        }
      }
      if (v.fire)
        for (let j = 0; j < 8; j++)
          add(
            "light",
            j % 2 ? 0xff6315 : 0xffcf2e,
            x + 0.52 * Math.sin(j),
            y + 0.63,
            z + 0.52 * Math.cos(j),
            0.46,
            1.6 + 0.95 * Math.sin(flameTime + j),
            0.44,
          );
    });
    if (night && !miniature)
      for (let i = 0; i < 60; i++) {
        const x = 7 * Math.cos(i * 13.4) + 0.44 * Math.sin(t + i),
          z = 5 * Math.sin(i * 17) + 0.36 * Math.cos(i + t);
        add(
          "light",
          0xffec80,
          x,
          height(s.seed, x, z) + 0.6 + 0.32 * Math.sin(t * 2 + i),
          z,
          0.065 + 0.042 * Math.sin(i + 3 * t),
        );
      }
    if (s.level >= 3) {
      if (coastSeed !== s.seed) {
        coastSeed = s.seed;
        coast = 6;
        while (coast < 11 && height(s.seed, 0, coast) > 0.12) coast += 0.08;
        approach = quayApproach(s.seed, coast);
        shelterSite = undefined;
      }
      harbor(add, coast, t, night, miniature, approach);
      if (!miniature && !snow && openedCommercialQuay(s)) {
        shelterSite ??= tradeShelterSite(s.seed, coast);
        tradeShelter(add, shelterSite);
      }
    }
    if (miniature) {
      b.flush();
      return;
    }
    s.people.forEach((p, i) => {
      let pose = poses.get(p);
      if (!pose) {
        pose = { x: p.x, z: p.z, yaw: 0, stride: 0 };
        poses.set(p, pose);
      }
      const dx = p.x - pose.x,
        dz = p.z - pose.z,
        travel = Math.hypot(dx, dz);
      const ease = 1 - Math.exp(-dt * 17);
      if (travel > 0.01) {
        pose.yaw = Math.atan2(dx, dz);
        pose.stride += travel * ease * 11;
      }
      pose.x += dx * ease;
      pose.z += dz * ease;
      const cos = Math.cos(pose.yaw),
        sin = Math.sin(pose.yaw);
      const add = (
        shape: Shape,
        c: number,
        u: number,
        v: number,
        w: number,
        W: number,
        H = W,
        D = W,
        roll = 0,
      ) => {
        b.put(
          shape,
          c,
          x + (u - x) * cos + (w - z) * sin,
          v,
          z + (w - z) * cos - (u - x) * sin,
          W,
          H,
          D,
          pose.yaw,
          roll,
        );
      };
      const { x, z } = pose,
        y = height(s.seed, x, z),
        step = travel < 0.01 ? 0 : Math.sin(pose.stride),
        h = y + Math.abs(step) * 0.055;
      const shirt = [0x287aba, 0xde3831, 0xf5b72a, 0x257d68, 0x9745ae][i % 5],
        skin = [0xffbf82, 0xca7844, 0x884325][i % 3];
      for (const f of [-1, 1]) {
        add(
          "pole",
          brown,
          x + 0.069 * f,
          h + 0.096,
          z + step * f * 0.06,
          0.097,
          0.2,
          0.11,
        );
        add(
          "ball",
          skin,
          x + 0.165 * f,
          h + (p.carry === "Arbre" ? 0.32 : 0.27 + (p.fear ? 0.24 : 0)),
          z + (p.carry === "Arbre" ? 0.15 : -step * f * 0.09),
          0.093,
          0.19,
          0.102,
        );
      }
      add("pole", shirt, x, h + 0.268, z, 0.33, 0.31, 0.31);
      add("ball", skin, x, h + 0.52, z, 0.393, 0.39, 0.39);
      add(
        "ball",
        i % 2 ? brown : 0x382339,
        x,
        h + 0.63,
        z - 0.038,
        0.436,
        0.27,
        0.429,
      );
      for (const f of [-1, 1])
        add(
          "ball",
          0x281f26,
          x + 0.075 * f,
          h + 0.521,
          z + 0.178,
          0.038,
          0.058,
          0.04,
        );
      if (i % 3 === 1) {
        add("pole", 0xffbe5b, x, h + 0.69, z, 0.55, 0.055, 0.55);
        add("pole", 0xe99632, x, h + 0.77, z, 0.32, 0.15, 0.32);
      }
      // A carried log spans both hands; stone and food keep their small loads.
      if (p.carry === "Arbre")
        add("pole", 0x9c5e33, x, h + 0.34, z + 0.23, 0.22, 0.72, 0.22, Math.PI / 2);
      else if (p.carry)
        add(
          "stone",
          p.carry === "Roche" ? 0xa49183 : 0xff6034,
          x,
          h + 0.34,
          z + 0.23,
          0.32,
          0.2,
          0.17,
        );
      if (p.bless || p.fear || p.hunger > 75)
        add(
          "light",
          p.bless ? 0xffec6a : 0xff3820,
          x,
          h + 1,
          z,
          0.13,
          0.23,
          0.13,
        );
    });
    for (let i = 0; i < 5; i++) {
      const a = i * 0.19 + t * 0.12,
        x = Math.sin(a) * 9 + i * 0.42,
        z = Math.cos(a) * 7;
      for (const wing of [-1, 1])
        add(
          "box",
          0xfff8ea,
          x + wing * 0.135,
          3.3 + i * 0.14,
          z,
          0.29,
          0.048,
          0.095,
          0,
          wing * (0.18 + 0.53 * Math.cos(t * 6 + i)),
        );
    }
    for (let i = 0; i < 9; i++) {
      const x = ((t * 0.15 + i * 13) % 44) - 22,
        z = ((i * 17) % 32) - 16;
      if (Math.abs(z) < 10 && Math.abs(x) < 12) continue;
      for (let j = -2; j < 3; j++)
        add(
          "ball",
          0xfff7df,
          x + j * 0.86,
          3.8,
          z,
          2,
          1.86 - 0.65 * Math.abs(j),
          1.64,
        );
    }
    b.flush();
  };
}
