import * as T from "three";
import { height, random } from "./world";
import type { State } from "./sim";
const shapes = {
  stone: new T.DodecahedronGeometry(0.5),
  ball: new T.IcosahedronGeometry(0.5, 1),
  box: new T.BoxGeometry(),
  pole: new T.CylinderGeometry(0.4, 0.5, 1, 7),
  fir: new T.ConeGeometry(0.5, 1, 8),
  roof: new T.CylinderGeometry(0.34, 0.71, 1, 4).rotateY(Math.PI / 4),
  light: new T.SphereGeometry(0.5, 6, 4),
  tile: new T.BoxGeometry(),
};
type Shape = keyof typeof shapes;
export function batch(scene: T.Scene, limit: number) {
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
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
      }
    },
  };
}
export function decorate(scene: T.Scene, s: State) {
  const { put, flush } = batch(scene, 2600),
    r = { rng: s.seed },
    rnd = () => random(r);
  for (let i = 0; i < 2100; i++) {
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
  for (let i = 0; i < 115; i++) {
    const z = -1 + i * 0.068,
      x = 0.42 * Math.sin(z * 1.25) + (rnd() - 0.5) * 0.8;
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
  flush();
}
const brown = 0x61352c,
  cream = 0xffe4ad;
export function models(scene: T.Scene) {
  const b = batch(scene, 1450),
    add = b.put;
  return (s: State, t: number, night: boolean) => {
    b.reset();
    s.sites.forEach((v, i) => {
      let { x, z, kind, stock, tier } = v;
      let y = height(s.seed, x, z);
      const k = 0.76 + ((i * 37) % 31) * 0.016,
        sway = 0.048 * Math.sin(t * 1.8 + i);
      if (kind === "Arbre" || kind === "Verger") {
        if (stock < 1) {
          if (stock >= 0) add("pole", brown, x, y, z, 0.22, 0.38, 0.22);
          return;
        }
        let a = k * Math.min(1, 0.55 + stock / 10) * v.built;
        add("pole", brown, x, y + 0.45 * a, z, 0.21 * a, a, 0.21 * a, 0, sway);
        if (i % 3 === 0 && kind === "Arbre") {
          for (let j = 0; j < 3; j++)
            add(
              "fir",
              [0x126154, 0x218160, 0x52a950][j],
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
              shade[j],
              x + (j === 2 ? 0 : j ? 0.29 : -0.24) * a + sway,
              y + (1 + j * 0.21) * a,
              z + Math.sin(j * 4) * 0.21,
              0.98 * a,
              1.02 * a,
              0.95 * a,
              i + j,
            );
          if (kind === "Verger")
            for (let j = -1; j < 2; j++)
              add(
                "ball",
                0xff4733,
                x + j * 0.26 + sway,
                y + (1.15 + 0.22 * j) * a,
                z + 0.5 * a,
                0.173 * a,
              );
        }
      } else if (kind === "Roche") {
        if (stock < 1) return;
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
        add("box", 0x985537, x, y + 0.08, z, 1.8, 0.2, 1.6);
        for (let j = 0; j < 6; j++)
          add(
            "box",
            s.dry ? 0xcf8937 : 0xffcf38,
            x - 0.72 + j * 0.29,
            y + 0.24,
            z,
            0.19,
            v.built * 0.44,
            1.42,
          );
      } else {
        const shrine = kind === "Sanctuaire",
          a =
            v.built *
            (shrine ? 1.47 + 0.13 * (s.level - 3) : 0.87 + tier * 0.08);
        const roof = shrine ? 0x197b83 : [0xc44724, 0xec6b27, 0xac3030][i % 3];
        function part(
          m: Shape,
          c: number,
          u: number,
          h: number,
          w: number,
          l: number,
          H: number,
          D: number,
        ) {
          add(m, c, x + u, y + h * a, z + w, l, H * a, D);
        }
        part("box", 0x8e7966, 0, 0.05, 0, 1.7, 0.35, 1.37);
        part("box", cream, 0, 0.64, 0, 1.48, 1, 1.19);
        for (const j of [-1, 1]) {
          for (const f of [-1, 1])
            part("box", brown, 0.72 * j, 0.62, 0.58 * f, 0.1, 1.1, 0.1);
          part("box", brown, 0.47 * j, 0.7, 0.603, 0.29, 0.35, 0.05);
          part(
            night ? "tile" : "box",
            night ? 0xffd344 : 0x386069,
            0.47 * j,
            0.7,
            0.636,
            0.21,
            0.25,
            0.04,
          );
          part("box", brown, 0.47 * j, 0.7, 0.66, 0.032, 0.27, 0.02);
          part("box", brown, 0.74 * j, 0.62, 0, 0.05, 0.38, 0.34);
          part("box", 0xe8a23a, 0.74 * j, 0.2, 0, 0.13, 0.13, 1.4);
        }
        part("box", brown, 0, 0.48, 0.61, 0.43, 0.75, 0.1);
        part("box", 0xa65c32, 0, 0.45, 0.67, 0.31, 0.64, 0.04);
        part("box", 0xe6b579, 0, 0.13, 0.79, 0.62, 0.23, 0.27);
        part("box", brown, 0, 1.09, 0, 1.94, 0.18, 1.68);
        part("roof", roof, 0, 1.46, 0, 2.06, 0.72, 1.82);
        part("roof", shrine ? 0x21a598 : 0xf58d37, 0, 1.88, 0, 1.14, 0.28, 1);
        part("box", 0xffbf55, 0, 2.03, 0, 0.64, 0.09, 0.53);
        part("box", 0x946254, 0.59, 1.73, -0.22, 0.25, 0.84, 0.27);
        part("box", brown, 0.59, 2.15, -0.22, 0.34, 0.13, 0.34);
        if (shrine || tier >= 2) {
          part("pole", brown, 0, 2.35, 0, 0.055, 0.73, 0.055);
          part(
            "box",
            shrine ? 0xffcb39 : 0xe7462b,
            0.22,
            2.55,
            0,
            0.48,
            0.26,
            0.055,
          );
        }
        if (shrine) part("light", 0xffe892, 0, 2.95, 0, 0.32, 0.5, 0.32);
        if (v.built === 1)
          for (let j = 0; j < 3; j++) {
            const u = (t * 0.35 + j / 3 + i) % 1;
            add(
              "ball",
              0xeee7d5,
              x + 0.59 + 0.52 * u,
              y + 2.18 * a + u,
              z - 0.22,
              0.19 * Math.sin(Math.PI * u),
            );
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
            1.6 + 0.95 * Math.sin(11 * t + j),
            0.44,
          );
    });
    if (night)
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
    s.people.forEach((p, i) => {
      const { x, z } = p,
        y = height(s.seed, x, z),
        step = p.wait ? 0 : Math.sin(t * 12 + i),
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
          h + 0.27 + (p.fear ? 0.24 : 0),
          z - step * f * 0.09,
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
      if (p.carry)
        add(
          "stone",
          p.carry === "Arbre"
            ? 0x874325
            : p.carry === "Roche"
              ? 0xa49183
              : 0xff6034,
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
