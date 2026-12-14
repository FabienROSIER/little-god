import * as T from "three";
import { batch } from "./models";
import { flags, hostile, type Realm, type Land } from "./realm";
import { random } from "./world";

const turf = [
  0x88bf4b, 0x64ab43, 0xb7d55b, 0xa69b85, 0x80cc77, 0x654448, 0xf5bd6a,
  0xc0e5f7, 0xa687d2, 0xecdc90,
];
const TAU = Math.PI * 2;
function terrain(l: Land, seed: number) {
  const g = new T.BufferGeometry(),
    v: number[] = [],
    colors: number[] = [],
    idx: number[] = [];
  const rng = { rng: seed + l.id * 273 },
    k = l.kind;
  const edges = [4.12, 3.8, 3.51, 3.3, 3, 2.4, 1.9, 1.4, 0.85, 0.4, 0];
  const rise = [
    -0.06, 0.012, 0.09, 0.19, 0.38, 0.43, 0.48, 0.53, 0.58, 0.64, 0.65,
  ];
  for (const [j, d] of edges.entries())
    for (let i = 0; i < 32; i++) {
      const a = (TAU * i) / 32,
        off = Math.sin(3 * a + k) * 0.08 + Math.sin(7 * a + seed) * 0.045;
      const radius = d * (1 + off) * (l.id === 9 ? 0.65 : 1);
      const x = radius * Math.cos(a),
        z = radius * Math.sin(a) * 0.87;
      const h = rise[j] + (j > 4 && j < 10 ? random(rng) * 0.065 : 0);
      v.push(x, h, z);
      const c = new T.Color(
        [0x42c7ba, 0x90f4de, 0xffebb2, 0xf2cd83][j] ?? turf[k],
      ).multiplyScalar(0.91 + 0.14 * random(rng));
      colors.push(c.r, c.g, c.b);
      if (j) {
        const n = j * 32 + i,
          m = j * 32 + ((i + 1) % 32);
        idx.push(n - 32, n, m - 32, m - 32, n, m);
      }
    }
  g.setAttribute("position", new T.Float32BufferAttribute(v, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const mesh = new T.Mesh(
    g,
    new T.MeshStandardMaterial({
      vertexColors: true,
      flatShading: true,
      side: T.DoubleSide,
    }),
  );
  mesh.position.set(l.x, 0, l.z);
  return mesh;
}
export function chart(renderer: T.WebGLRenderer, seed: number) {
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
  const sun = new T.DirectionalLight(0xffefd5, 2.25);
  sun.position.set(-5, 12, 7);
  scene.add(sun, new T.HemisphereLight(0xfffbf0, 0x93d9ed, 1.65));
  const sea = new T.ShaderMaterial({
    uniforms: { t: { value: 0 } },
    vertexShader: `
 varying vec2 p;
 void main(){p=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
 `,
    fragmentShader: `varying vec2 p;uniform float t;
 void main(){
 float w=sin(p.x*1.6+t)+sin(4.5*p.y+t+sin(2.*p.x))+.7*sin(6.7*p.y-t*.6);
 vec3 c=mix(vec3(.028,.21,.36),vec3(.028,.55,.63),.64+.16*sin(.4*p.x+.32*p.y)+.08*cos(p.x*.8-p.y*.48)-.013*length(p));
 c+=.009*w+smoothstep(2.42,2.7,w)*.29;
 gl_FragColor=vec4(c,1.);}`,
  });
  scene.add(
    new T.Mesh(new T.PlaneGeometry(200, 200).rotateX(-Math.PI / 2), sea),
  );
  const ground: T.Mesh[] = [];
  const parts = batch(scene, 1600),
    put = parts.put;
  const ring = new T.Mesh(
    new T.RingGeometry(4.11, 4.22, 72).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ color: 0xffe491 }),
  );
  scene.add(ring);
  let t = 0,
    stretch = 1;
  const horizontal = (l: Land) =>
    l.x * stretch + Math.sin(l.z * 0.19) * (stretch - 1) * 3.1;
  const pos = new T.Vector3();
  function project(l: Land) {
    pos.set(horizontal(l), 0, l.z).project(camera);
    return [((1 + pos.x) * innerWidth) / 2, ((1 - pos.y) * innerHeight) / 2];
  }
  function ship(x: number, z: number, yaw: number, c: number, size: number) {
    const y = 0.38 + Math.sin(t * 3 + x) * 0.06;
    put("stone", 0x663525, x, y, z, 0.77 * size, 0.52 * size, 1.86 * size, yaw);
    put(
      "pole",
      0x663525,
      x,
      y + 0.83 * size,
      z,
      0.08 * size,
      1.68 * size,
      0.08 * size,
    );
    put(
      "box",
      0xfff5cc,
      x,
      y + 0.95 * size,
      z,
      0.95 * size,
      1.04 * size,
      0.14 * size,
      yaw + 0.48,
    );
    put(
      "box",
      c,
      x,
      y + 0.97 * size,
      z,
      1 * size,
      0.25 * size,
      0.19 * size,
      yaw + 0.48,
    );
    put(
      "box",
      c,
      x + 0.2 * size,
      y + 1.62 * size,
      z,
      0.51 * size,
      0.25 * size,
      0.08 * size,
    );
    for (let j = 0; j < 4; j++)
      put(
        "light",
        0xadede6,
        x - Math.sin(yaw) * (1 + j * 0.29) * size,
        0.05,
        z - Math.cos(yaw) * (1 + j * 0.29) * size,
        (0.48 - j * 0.09) * size,
        0.06,
        0.29 * size,
      );
  }
  function render(
    r: Realm,
    selected: number,
    zoom: boolean,
    rect: DOMRect,
    dt: number,
  ) {
    t += dt;
    sea.uniforms.t.value = t;
    stretch = zoom
      ? 1
      : Math.max(1, Math.min(1.86, (rect.width / rect.height) * 0.87));
    const land = r.lands[selected],
      u = zoom ? land.x : 0,
      w = zoom ? land.z : 0;
    const tilt = zoom ? 0.62 : 1.04;
    const scale = Math.min(
      rect.width / (zoom ? 10.4 : 32),
      rect.height / (zoom ? 8.6 : 28),
    );
    const span = innerHeight / scale,
      width = innerWidth / scale;
    const x = u + (innerWidth / 2 - rect.x - rect.width / 2) / scale;
    const z =
      w + (innerHeight / 2 - rect.y - rect.height / 2) / scale / Math.sin(tilt);
    camera.position.set(x, 70 * Math.sin(tilt), z + 70 * Math.cos(tilt));
    camera.lookAt(x, 0, z);
    camera.top = span / 2;
    camera.bottom = -span / 2;
    camera.left = -width / 2;
    camera.right = width / 2;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    ring.position.set(horizontal(land), 0.075, land.z);
    ring.scale.setScalar((selected === 9 ? 0.7 : 1) + 0.035 * Math.sin(t * 2));
    parts.reset();
    for (const l of r.lands) {
      if (!ground[l.id]) {
        ground[l.id] = terrain(l, seed);
        scene.add(ground[l.id]);
      }
      ground[l.id].visible = !zoom || l.id === selected;
      if (!ground[l.id].visible) continue;
      const x = (ground[l.id].position.x = horizontal(l)),
        { z, kind: k } = l,
        flag = flags[l.owner] ?? 0xfff3cf;
      if (!l.known) {
        for (let j = 0; j < 10; j++)
          put(
            "ball",
            j % 3 ? 0xd4eae9 : 0xb5d2d7,
            x + Math.sin(j * 4) * 2 + 0.22 * Math.sin(t + j),
            0.68 + (j % 3) * 0.33,
            z + Math.cos(j * 2.7) * 1.28,
            3.4,
            2.23,
            2.6,
          );
        continue;
      }
      const tall = k === 3 || k === 5 || k === 7;
      if (l.id !== 9) {
        for (let j = 0; j < 3; j++) {
          const h = (tall ? 3.5 : 1.93) - Math.abs(j - 1) * 0.86;
          put(
            "fir",
            k === 5 ? 0x60454d : 0x78797f,
            x + (j - 1) * 1.14,
            0.42 + h / 2,
            z - 1.42,
            2.65,
            h,
            2.4,
            j,
          );
          if (tall)
            put(
              "fir",
              k === 5 ? 0xff5922 : 0xe9f9ff,
              x + (j - 1) * 1.14,
              0.42 + h * 0.84,
              z - 1.42,
              0.97,
              h * 0.35,
              0.87,
              j,
            );
        }
        if (k === 5)
          for (let j = 0; j < 4; j++)
            put(
              "ball",
              0x97706b,
              x + Math.sin(j + t) * 0.27,
              3.9 + ((t + j) % 4) * 0.43,
              z - 1.42,
              0.45 + 0.25 * Math.sin(t + j),
            );
      }
      for (let j = 0; j < (k === 1 ? 22 : 9); j++) {
        const a = j * 2.4 + k,
          d = (2.18 + 0.41 * Math.sin(j * 8)) * (l.id === 9 ? 0.59 : 1);
        const tx = x + Math.sin(a) * d,
          tz = z + Math.cos(a) * d * 0.89;
        if (tz > z && Math.abs(tx - x) < 1.55) continue;
        put("pole", 0x7d5530, tx, 0.76, tz, 0.14, 0.82, 0.16);
        put(
          k === 6 ? "stone" : "fir",
          k === 7
            ? 0xd7faff
            : k === 8
              ? 0xfc98ce
              : k === 6
                ? 0xbe7c47
                : j % 2
                  ? 0x277859
                  : 0x54a139,
          tx,
          1.18,
          tz,
          0.85,
          k === 6 ? 0.63 : 1.46,
          0.86,
          j,
        );
      }
      if (l.owner >= 0) {
        const houses = Math.min(6, 1 + Math.floor(l.pop / 6));
        for (let i = 0; i < houses; i++) {
          const hx = x + ((i % 3) - 1) * 1.02,
            hz = z + 0.14 + Math.floor(i / 3) * 1.04;
          put("box", 0xffebbe, hx, 0.94, hz, 0.81, 0.86, 0.75);
          put("roof", flag, hx, 1.56, hz, 1.03, 0.68, 1);
          put("box", 0x684239, hx, 0.87, hz + 0.38, 0.23, 0.54, 0.06);
          put("box", 0x6e4534, hx + 0.28, 1.76, hz - 0.17, 0.13, 0.52, 0.16);
          for (const side of [-1, 1]) {
            put(
              "box",
              0x885031,
              hx + side * 0.265,
              1.02,
              hz + 0.38,
              0.19,
              0.25,
              0.05,
            );
            put(
              "light",
              0xffda73,
              hx + side * 0.265,
              1.02,
              hz + 0.41,
              0.12,
              0.17,
              0.025,
            );
          }
          if (zoom)
            for (let j = 0; j < 3; j++) {
              const phase = (t * 0.48 + j / 3 + i * 0.37) % 1;
              put(
                "ball",
                0xf3e6ce,
                hx + 0.28 + phase * 0.38,
                2 + phase,
                hz - 0.17,
                0.19 * (1 - phase),
              );
            }
        }
        put("pole", 0x6a4830, x + 0.15, 2, z - 0.38, 0.1, 3.42, 0.1);
        put(
          "box",
          flag,
          x + 0.69,
          3.38,
          z - 0.38,
          1.03,
          0.61,
          0.09,
          0,
          Math.sin(t * 3) * 0.08,
        );
        for (let j = 0; j < l.fort; j++) {
          put(
            "pole",
            0x9c9885,
            x + (j % 2 ? 1 : -1) * 1.58,
            1,
            z + 0.16 + Math.floor(j / 2) * 1.35,
            0.55,
            1.2,
            0.54,
          );
          put(
            "fir",
            flag,
            x + (j % 2 ? 1 : -1) * 1.58,
            1.73,
            z + 0.16 + Math.floor(j / 2) * 1.35,
            0.72,
            0.69,
            0.72,
          );
        }
        if (zoom && l.id === selected)
          for (let j = 0; j < Math.min(16, l.pop); j++) {
            const a = j * 2 + t * (j % 2 ? -0.46 : 0.38),
              px = x + Math.cos(a) * 1.99,
              pz = z + Math.sin(a) * 1.68;
            put("pole", flag, px, 0.73, pz, 0.19, 0.29, 0.2);
            put("ball", 0xfdc186, px, 0.95, pz, 0.23);
          }
        for (let j = 0; j < 8; j++) {
          put(
            "box",
            j % 2 ? 0xa56131 : 0xc78742,
            x,
            0.25,
            z + 2.12 + j * 0.23,
            0.83,
            0.21,
            0.21,
          );
          if (j % 3 === 0)
            for (const d of [-1, 1])
              put(
                "pole",
                0x76442a,
                x + d * 0.38,
                0.21,
                z + 2.12 + j * 0.23,
                0.12,
                0.63,
                0.12,
              );
        }
        if (l.shield > r.time)
          for (let j = 0; j < 20; j++)
            put(
              "light",
              0x80faff,
              x + 3.4 * Math.cos((j * TAU) / 20 + t),
              1.2 + 0.22 * Math.sin(j + t),
              z + 3.4 * Math.sin((j * TAU) / 20 + t),
              0.24,
            );
      }
      if (l.route || (!l.id && r.ships.length === 0))
        ship(x + 1.28, z + 3.45, 1.13, flag, 0.78);
      if (l.route) {
        const n = Math.floor(Math.hypot(x, z) * 1.8);
        for (let i = 0; i < n; i++)
          put("light", 0xffefa0, (x * i) / n, 0.08, (z * i) / n, 0.12);
      }
    }
    for (const f of r.ships) {
      if (zoom && f.from !== selected && f.to !== selected) continue;
      const a = r.lands[f.from],
        b = r.lands[f.to],
        p = Math.min(1, (r.time - f.start) / (f.arrival - f.start));
      const dx = horizontal(b) - horizontal(a),
        angle = Math.atan2(dx, b.z - a.z),
        d = Math.hypot(dx, b.z - a.z);
      const offset = 3.82 + (d - 7.64) * p;
      ship(
        horizontal(a) + Math.sin(angle) * offset,
        a.z + Math.cos(angle) * offset,
        angle,
        flags[f.god],
        1.18,
      );
      if (hostile(f) && p === 1)
        for (let i = 0; i < 12; i++) {
          const k = i % 2 ? 1 : -1,
            u = horizontal(b) + Math.sin(i * 7) * 1.5,
            v = b.z + 1.74 + k * (0.45 + 0.32 * Math.sin(t * 6 + i));
          put(
            "pole",
            flags[k === 1 ? f.god : b.owner],
            u,
            0.78,
            v,
            0.36,
            0.63,
            0.36,
          );
          put("ball", 0xffb978, u, 1.2, v, 0.39);
          if (i % 4 === 0)
            put(
              "light",
              0xffcf54,
              u,
              1.55,
              v,
              0.29 * Math.abs(Math.sin(t * 8)),
            );
        }
    }
    parts.flush();
    renderer.render(scene, camera);
  }
  return { render, project };
}
