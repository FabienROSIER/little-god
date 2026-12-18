import * as T from "three";
import { height } from "./world";
import { batch } from "./models";
import { civilSail } from "./civil-sail";
import { boardingFigure, boardingGuard } from "./boarding-figures";
import { flags, resistance, hostile, type Realm, type Land } from "./realm";
import { province } from "./province";
import type { State } from "./sim";
import { sunlight, lightCycle } from "./lighting";
import { playerCrossing } from "./voyage-guide";
import { seaRoute, seaPosition, seaDashes } from "./sea-route";
const TAU = Math.PI * 2;
export function chart(
  renderer: T.WebGLRenderer,
  capital: State,
  shadows: () => boolean,
) {
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
  const sun = new T.DirectionalLight(0xffefd5, 2.25);
  sun.position.set(-5, 12, 7);
  const hemi = new T.HemisphereLight();
  scene.add(sun, hemi, sun.target);
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.012;
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let focus = 0,
    shadowClock = 0,
    yaw = 0;

  const sea = new T.ShaderMaterial({
    uniforms: { light: { value: 1 }, t: { value: 0 } },
    vertexShader: `
 varying vec2 p;
 void main(){p=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
 `,
    fragmentShader: `varying vec2 p;uniform float t,light;
 void main(){
 float w=sin(p.x*1.6+t)+sin(4.5*p.y+t+sin(2.*p.x))+.7*sin(6.7*p.y-t*.6);
 vec3 c=mix(vec3(.028,.21,.36),vec3(.028,.55,.63),.64+.16*sin(.4*p.x+.32*p.y)+.08*cos(p.x*.8-p.y*.48)-.013*length(p));
 c+=.009*w+smoothstep(2.42,2.7,w)*.29;
 gl_FragColor=vec4(c*mix(vec3(.16,.27,.5),vec3(1.),light),1.);}`,
  });
  scene.add(
    new T.Mesh(
      new T.PlaneGeometry(300, 300)
        .rotateX(-Math.PI / 2)
        .translate(0, -0.055, 0),
      sea,
    ),
  );
  const ground: ReturnType<typeof province>[] = [];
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
  const paths = new Map<number, ReturnType<typeof seaRoute>>();
  let pathLayout = "";
  const pos = new T.Vector3();
  function project(l: Land) {
    pos.set(horizontal(l), 0, l.z).project(camera);
    return [((1 + pos.x) * innerWidth) / 2, ((1 - pos.y) * innerHeight) / 2];
  }
  function ship(
    x: number,
    z: number,
    yaw: number,
    c: number,
    size: number,
    wake: boolean,
    kind: "appui" | "galley" | "civil" | "scout",
  ) {
    const appui = kind === "appui",
      rowed = kind === "galley",
      scout = kind === "scout";
    const y = size * (0.18 + Math.sin(t * 3 + x) * 0.035);
    put("stone", 0x663525, x, y, z, (scout ? 0.60 : 0.77) * size, 0.52 * size, 1.86 * size, yaw);
    const forwardX = appui ? Math.sin(yaw) * size : 0,
      forwardZ = appui ? Math.cos(yaw) * size : 0,
      mastX = x + forwardX * 0.47,
      mastZ = z + forwardZ * 0.47;
    put(
      "pole",
      0x663525,
      mastX,
      y + (appui ? 0.76 : rowed ? 0.59 : scout ? 1.12 : 0.83) * size,
      mastZ,
      0.08 * size,
      (appui ? 1.5 : rowed ? 1.15 : scout ? 2.23 : 1.68) * size,
      0.08 * size,
    );
    if (appui || rowed)
      put(
        "box",
        rowed ? c : 0xfff5cc,
        mastX,
        y + (appui ? 0.9 : 0.7) * size,
        mastZ,
        (appui ? 0.83 : 1.06) * size,
        (appui ? 0.98 : 0.57) * size,
        0.14 * size,
        yaw + 0.48,
      );
    if (appui) {
      // Reassign the stripe and pennant boxes to a second mast and sail.
      // Same material batches and triangle budget; keep the divine colour.
      const aftX = x - forwardX * 0.52,
        aftZ = z - forwardZ * 0.52;
      put(
        "box",
        0x663525,
        aftX,
        y + 0.64 * size,
        aftZ,
        0.075 * size,
        1.28 * size,
        0.075 * size,
        yaw,
      );
      put(
        "box",
        c,
        aftX,
        y + 0.78 * size,
        aftZ,
        0.74 * size,
        0.86 * size,
        0.14 * size,
        yaw + 0.48,
      );
    } else if (rowed) {
      // Reassign the civil trim boxes to a pair of oars. The hull, path,
      // and renderer budgets are identical; the silhouette signals a fight.
      for (const side of [-1, 1])
        put(
          "box",
          0xe9c69a,
          x + side * 0.65 * size * Math.cos(yaw),
          y + 0.21 * size,
          z - side * 0.65 * size * Math.sin(yaw),
          0.78 * size,
          0.13 * size,
          0.18 * size,
          yaw - side * 0.24,
        );
    } else civilSail(put, x, y, z, yaw, c, size, scout);
    if (!wake) return;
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
    const day = sunlight(capital.t);
    lightCycle(sun, hemi, day);
    sea.uniforms.light.value = day;
    stretch = zoom
      ? 1
      : Math.max(1, Math.min(1.86, (rect.width / rect.height) * 0.87));
    // Keep a player-chosen close-up still during automatic landing cues.
    const reduced = reducedMotion.matches;
    const action =
      !reduced && zoom && r.ships.find((f) => f.to === selected && hostile(f));
    const goal = action
      ? Math.min(1, Math.max(0, 1 - (action.arrival - r.time) / 40))
      : 0;
    focus =
      reduced || !zoom || !dt
        ? goal
        : focus + (goal - focus) * (1 - Math.exp(-7 * dt));
    const land = r.lands[selected],
      u = zoom ? land.x : 0,
      w = zoom ? land.z + focus * 1.78 : 0;
    const tilt = zoom ? 0.79 - focus * 0.18 : 0.98;
    const scale = Math.min(
      rect.width / (zoom ? 8.6 - focus * 3.35 : 32),
      rect.height / (zoom ? 6.8 - focus * 2.9 : 28),
    );
    const span = innerHeight / scale,
      width = innerWidth / scale;
    const x = (innerWidth / 2 - rect.x - rect.width / 2) / scale;
    const z =
      (innerHeight / 2 - rect.y - rect.height / 2) / scale / Math.sin(tilt);
    if (!zoom) yaw = 0;
    const offset = z * Math.sin(tilt);
    camera.position.set(
      u + Math.sin(yaw) * 70 * Math.cos(tilt),
      70 * Math.sin(tilt),
      w + Math.cos(yaw) * 70 * Math.cos(tilt),
    );
    camera.lookAt(u, 0, w);
    camera.top = span / 2 - offset;
    camera.bottom = -span / 2 - offset;
    camera.left = x - width / 2;
    camera.right = x + width / 2;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    ring.visible = !zoom;
    sun.position.set(u - 7, 13, w + 4);
    sun.target.position.set(u, 0, w);
    sun.castShadow = zoom && shadows();
    if (sun.castShadow && shadowClock <= t) {
      Object.assign(sun.shadow.camera, {
        left: -5,
        right: 5,
        bottom: -5,
        top: 5,
        near: 0.1,
        far: 32,
      });
      sun.shadow.camera.updateProjectionMatrix();
      renderer.shadowMap.needsUpdate = true;
      shadowClock = t + 0.1;
    }
    if (!zoom) shadowClock = 0;
    ring.position.set(horizontal(land), 0.075, land.z);
    ring.scale.setScalar((selected === 9 ? 0.7 : 1) + 0.035 * Math.sin(t * 2));
    parts.reset();
    for (const l of r.lands) {
      const x = horizontal(l),
        z = l.z;
      if (ground[l.id]) ground[l.id].root.visible = false;
      if (zoom && l.id !== selected) continue;
      if (!l.known) {
        for (let j = 0; j < 10; j++)
          put(
            "ball",
            j % 3 ? 0xd4eae9 : 0xb5d2d7,
            x + Math.sin(j * 4 + l.id) * 2 + 0.22 * Math.sin(t + j),
            0.68 + (j % 3) * 0.33,
            z + Math.cos(j * 2.7 + l.id) * 1.28,
            3.4,
            1.7 + 0.61 * Math.cos(j + l.id),
            2.6,
          );
        continue;
      }
      if (!ground[l.id]) {
        ground[l.id] = province(capital, l);
        scene.add(ground[l.id].root);
      }
      const village = ground[l.id];
      village.root.position.set(x, 0, z);
      village.root.scale.setScalar(!zoom && l.id === 9 ? 0.224 : 0.356);
      village.root.visible = true;
      village.draw(zoom, t, day, dt);
      if (l.owner >= 0) {
        if (l.shield > r.time)
          for (let j = 0; j < 20; j++)
            put(
              "light",
              0x80faff,
              x + 3.4 * Math.cos((j * TAU) / 20 + t),
              1.2 + 0.22 * Math.sin(j + t),
              z + 3.4 * Math.sin((j * TAU) / 20 + t),
              0.11,
            );
      }
      if (l.route && !zoom) {
        const n = Math.floor(Math.hypot(x, z) * 1.8);
        for (let i = 0; i < n; i++)
          put("light", 0xffefa0, (x * i) / n, 0.08, (z * i) / n, 0.12);
      }
    }
    const layout = stretch + ":" + r.lands.length;
    if (pathLayout !== layout) {
      paths.clear();
      pathLayout = layout;
    }
    for (const f of r.ships) {
      if (zoom && f.from !== selected && f.to !== selected) continue;
      const b = r.lands[f.to],
        p = Math.min(1, (r.time - f.start) / (f.arrival - f.start));
      const key = f.from * r.lands.length + f.to;
      let path = paths.get(key);
      if (!path) {
        path = seaRoute(
          r.lands.map((l) => ({ x: horizontal(l), z: l.z })),
          f.from,
          f.to,
        );
        paths.set(key, path);
      }
      const guide =
        !zoom && playerCrossing(f, r.time) ? seaDashes(path, p) : [];
      for (const dash of guide) {
        if (dash.length < 0.03) continue;
        put(
          "light",
          dash.passed ? 0xa9f3dc : 0x65bdae,
          dash.x,
          0.07,
          dash.z,
          Math.min(0.27, Math.max(0.12, 2 / scale)),
          0.052,
          dash.length,
          dash.angle,
        );
      }
      const boat = seaPosition(path, p * path.length);
      ship(
        boat.x,
        boat.z,
        boat.angle,
        flags[f.god],
        zoom ? 0.52 : 1.18,
        !guide.length && p < 1,
        f.mission === "support"
          ? "appui"
          : hostile(f)
            ? "galley"
            : f.mission === "explore"
              ? "scout"
              : "civil",
      );
      if (hostile(f) && (!zoom || b.id === selected)) {
        const cx = horizontal(b),
          cz = b.z + 2.54;
        if (f.intervention) {
          const color = f.intervention === "grace" ? 0x71ffdc : 0xf9aeff;
          for (let j = 0; j < 36; j++) {
            const a = (j * TAU) / 36 + t * 1.6,
              d =
                1.48 +
                0.12 * Math.sin(t * 5 + j) -
                Math.max(0, 1 - (r.time - (f.invoked ?? 0)) / 12);
            const phase = (j / 36 + t * 0.56) % 1;
            put(
              "light",
              color,
              cx + Math.cos(a) * d,
              0.35 + phase * 1.3,
              cz + Math.sin(a) * d * 0.55,
              0.08 * (1 - phase) + 0.025,
            );
          }
        }
        if (p === 1) {
          const phase = (r.time - f.arrival) / 100;
          for (let j = 0; j < 22; j++) {
            const a = j * 2.4,
              drift = (t * 0.9 + j * 0.047) % 1;
            put(
              "ball",
              0xe6b476,
              cx + Math.cos(a) * (drift + 0.28),
              0.25 + drift * 0.36,
              cz + Math.sin(a) * 0.35,
              0.17 * (1 - drift),
            );
            if (phase > 0.5)
              put(
                "light",
                0xffd685,
                cx + Math.sin(a) * drift,
                0.5 + drift * 0.65,
                cz + Math.cos(a) * drift,
                0.045 * (1 - drift),
              );
          }
          for (let j = 0; j < 28; j++) {
            const d = (phase * 2) % 1;
            put(
              "light",
              0xffecb2,
              cx + Math.cos((j * TAU) / 28) * d * 1.87,
              0.36,
              cz + Math.sin((j * TAU) / 28) * d * 0.7,
              0.079 * (1 - d),
            );
          }
        }
      }
      if (hostile(f) && p === 1 && (!zoom || b.id === selected)) {
        const sign = resistance(b, r, f).repelled ? 1 : -1;
        const push =
          sign * Math.max(0, (r.time - f.arrival) / 100 - 0.5) * 0.45;
        for (let i = 0; i < 12; i++) {
          const k = i % 2 ? 1 : -1,
            u = horizontal(b) + (Math.floor(i / 2) - 2.5) * 0.31,
            v = b.z + 2.54 + push + k * (0.21 + 0.1 * Math.sin(t * 5 + i));
          const seed = b.id ? (b.town?.seed ?? capital.seed) : capital.seed;
          const y =
              Math.max(
                0,
                height(seed, (u - horizontal(b)) / 0.356, (v - b.z) / 0.356) *
                  0.356,
              ) +
              0.145 +
              0.035 * Math.sin(i + t * 10),
            c = flags[k === 1 ? f.god : b.owner] ?? 0xdddddd;
          boardingFigure(
            put,
            u,
            y,
            v,
            c,
            0.034 * Math.cos(t * 10 + i),
            k === 1,
            k === 1 ? boardingGuard(r.time - f.arrival, Math.floor(i / 2), reduced) : 0,
          );
          if (i < 2) {
            put("pole", 0x70412a, u - 0.13, y + 0.32, v, 0.033, 0.85, 0.033);
            put(
              "box",
              c,
              u - 0.27,
              y + 0.65,
              v,
              0.31,
              0.2,
              0.034,
              Math.sin(t * 3) * 0.25,
            );
          }
          if (i % 4 === 0)
            put(
              "light",
              0xffdf84,
              u,
              y + 0.42,
              v,
              0.12 * Math.abs(Math.sin(t * 6 + i)),
            );
        }
      }
    }
    parts.flush();
    renderer.render(scene, camera);
  }
  function pick(l: Land, x: number, y: number) {
    const town = l.id ? l.town : capital;
    if (!town) return;
    let best = 19,
      person: State["people"][number] | undefined;
    for (const p of town.people) {
      pos
        .set(
          l.x + p.x * 0.356,
          (height(town.seed, p.x, p.z) + 0.49) * 0.356,
          l.z + p.z * 0.356,
        )
        .project(camera);
      const d = Math.hypot(
        ((pos.x + 1) * innerWidth) / 2 - x,
        ((1 - pos.y) * innerHeight) / 2 - y,
      );
      if (d < best) {
        best = d;
        person = p;
      }
    }
    return person;
  }
  return {
    render,
    pick,
    project,
    rotate: (delta: number) => {
      yaw += delta;
    },
  };
}
