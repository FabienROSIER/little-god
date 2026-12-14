import * as T from "three";
import { height, random } from "./world";
import type { State, Person } from "./sim";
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
export function decorate(scene: T.Object3D, s: State) {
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
export function models(scene: T.Object3D) {
  const b = batch(scene, 1450),
    add = b.put;
  const poses = new WeakMap<
    Person,
    { x: number; z: number; yaw: number; stride: number }
  >();
  let windmill = 0,
    last = 0;
  return (
    s: State,
    t: number,
    night: boolean,
    dt: number,
    snow = false,
    miniature = false,
  ) => {
    windmill += (t - last) * ((s.surge ?? 0) > s.t ? 4 : 0.84);
    last = t;
    b.reset();
    s.sites.forEach((v, i) => {
      let { x, z, kind, stock, tier } = v;
      let y = height(s.seed, x, z);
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
      if (kind === "Arbre" || kind === "Verger") {
        if (stock < 1 && !v.fire) {
          if (stock >= 0) add("pole", brown, x, y, z, 0.22, 0.38, 0.22);
          return;
        }
        let a = k * Math.min(1, 0.55 + stock / 10) * v.built;
        if (miniature) {
          add(
            i % 3 ? "stone" : "fir",
            snow
              ? 0xd4eaf3
              : kind === "Verger"
                ? 0xff9d23
                : i % 2
                  ? 0x318647
                  : 0x65b431,
            x,
            y + 0.98 * a,
            z,
            1.42 * a,
            1.76 * a,
            1.4 * a,
            i,
          );
          return;
        }
        add("pole", brown, x, y + 0.45 * a, z, 0.21 * a, a, 0.21 * a, 0, sway);
        if (i % 3 === 0 && kind === "Arbre") {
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
        // The field's mill is a visible wind gauge.
        const mx = x + 0.42,
          mz = z - 0.55,
          a = v.built;
        add("pole", cream, mx, y + 0.75 * a, mz, 0.79, 1.6 * a, 0.79);
        add("fir", 0xae4733, mx, y + 1.79 * a, mz, 0.96, 0.8 * a, 0.96);
        add("ball", brown, mx, y + 1.34 * a, mz + 0.44, 0.23);
        for (let j = 0; j < 4; j++) {
          const r = windmill + (j * Math.PI) / 2;
          for (let k = 0; k < 2; k++) {
            const d = (k ? 0.64 : 0.43) * a;
            add(
              "box",
              k ? 0xffefb5 : brown,
              mx + Math.cos(r) * d,
              y + 1.34 * a + Math.sin(r) * d,
              mz + 0.45,
              k ? 0.52 * a : 0.92 * a,
              k ? 0.18 * a : 0.06 * a,
              0.05,
              0,
              r,
            );
          }
        }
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
            (shrine ? 1.47 + 0.13 * (s.level - 3) : 0.84 + tier * 0.065);
        const roof = shrine
          ? 0x147283
          : [0xb6422a, 0xd78027, 0x37658a, 0xc35331][(i + (x > 0 ? 2 : 0)) % 4];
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
        part(
          "roof",
          snow ? 0xf9ffff : shrine ? 0x21a598 : 0xf58d37,
          0,
          1.88,
          0,
          1.14,
          0.28,
          1,
        );
        part("box", 0xffbf55, 0, 2.03, 0, 0.64, 0.09, 0.53);
        if (shrine) {
          if (s.crowned) {
            const base = y + 3.68 * a + 0.12 * Math.sin(t * 2);
            for (let j = 0; j < 12; j++) {
              const angle = t * 0.6 + (j * Math.PI) / 6,
                u = x + 0.64 * Math.cos(angle),
                v = z + 0.64 * Math.sin(angle);
              add("tile", 0xffd961, u, base, v, 0.15, 0.23, 0.39, -angle);
              if (j % 2 === 0) {
                add("fir", 0xffb226, u, base + 0.29, v, 0.42, 0.71, 0.42);
                add("light", 0xffffcf, u, base + 0.64, v, 0.14);
              }
            }
          }
          part("box", 0x16465b, 0, 2.1, 0, 0.81, 0.56, 0.78);
          part("roof", 0x24918e, 0, 2.54, 0, 1.45, 0.49, 1.32);
          part("box", 0xf4bf56, 0, 2.79, 0, 0.75, 0.11, 0.68);
          part(
            "light",
            0xffdc64,
            0,
            3.18 + 0.05 * Math.sin(t * 2),
            0,
            0.41,
            0.42,
            0.41,
          );
          for (let k = 0; k < 12; k++) {
            const angle = (k * Math.PI) / 6 + t * 0.24;
            add(
              "tile",
              0xffc553,
              x + 0.48 * Math.cos(angle),
              y + 3.18 * a + 0.48 * Math.sin(angle),
              z,
              0.16,
              0.046,
              0.06,
              0,
              angle,
            );
          }
        } else {
          part("box", 0x946254, 0.59, 1.73, -0.22, 0.25, 0.84, 0.27);
          part("box", brown, 0.59, 2.15, -0.22, 0.34, 0.13, 0.34);
          if (tier >= 3) {
            part("roof", roof, 0, 0.91, 0.86, 0.92, 0.19, 0.63);
            for (const j of [-1, 1]) {
              part("pole", brown, j * 0.34, 0.47, 1.03, 0.07, 0.87, 0.07);
              part("box", 0x90503a, j * 0.52, 0.48, 0.72, 0.33, 0.13, 0.19);
              for (let f = -1; f <= 1; f++)
                part(
                  "ball",
                  f ? 0xf67470 : 0xffe6a3,
                  j * 0.52 + f * 0.115,
                  0.58,
                  0.72,
                  0.115,
                  0.118,
                  0.11,
                );
            }
          }
          if (tier >= 2 && i % 2) {
            part("pole", brown, 0, 2.35, 0, 0.055, 0.73, 0.055);
            part("box", 0xffce52, 0.22, 2.55, 0, 0.48, 0.26, 0.055);
          }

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
      // A landing stage on the south beach, where the path reaches the sea.
      let coast = 6;
      while (coast < 11 && height(s.seed, 0, coast) > 0.12) coast += 0.08;
      for (let j = 0; j < 12; j++) {
        const z = coast - 0.48 + j * 0.22;
        add("box", j % 2 ? 0xa66636 : 0xc98644, 0, 0.26, z, 1.22, 0.17, 0.2);
        if (j % 3 === 0)
          for (const d of [-1, 1])
            add("pole", brown, 0.58 * d, 0.12, z, 0.13, 0.86, 0.14);
      }
      const y = 0.39 + 0.05 * Math.sin(t * 2);
      add("stone", brown, 1.25, y, coast + 1, 0.89, 0.64, 2.1);
      add("pole", brown, 1.25, y + 0.98, coast + 1, 0.09, 2, 0.09);
      add("box", cream, 1.25, y + 1.12, coast + 1, 1.18, 1.22, 0.095, 0.34);
      add("box", 0xdf623b, 1.25, y + 1.18, coast + 1, 1.22, 0.31, 0.14, 0.34);
      add("box", 0xffbc39, 1.52, y + 1.94, coast + 1, 0.55, 0.28, 0.05);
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
