import * as T from "three";
import { batch } from "./models";
import { flags, resistance, hostile, type Realm, type Land } from "./realm";
import { province } from "./province";
import type { State } from "./sim";
import { sunlight, lightCycle } from "./lighting";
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
  let shadowClock = 0,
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
    const day = sunlight(capital.t);
    lightCycle(sun, hemi, day);
    sea.uniforms.light.value = day;
    stretch = zoom
      ? 1
      : Math.max(1, Math.min(1.86, (rect.width / rect.height) * 0.87));
    const land = r.lands[selected],
      u = zoom ? land.x : 0,
      w = zoom ? land.z : 0;
    const tilt = zoom ? 0.79 : 0.98;
    const scale = Math.min(
      rect.width / (zoom ? 8.6 : 32),
      rect.height / (zoom ? 6.8 : 28),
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
    for (const f of r.ships) {
      if (zoom && f.from !== selected && f.to !== selected) continue;
      const a = r.lands[f.from],
        b = r.lands[f.to],
        p = Math.min(1, (r.time - f.start) / (f.arrival - f.start));
      const dx = horizontal(b) - horizontal(a),
        angle = Math.atan2(dx, b.z - a.z),
        d = Math.hypot(dx, b.z - a.z);
      const offset = 4.12 + (d - 8.24) * p;
      ship(
        horizontal(a) + Math.sin(angle) * offset,
        a.z + Math.cos(angle) * offset,
        angle,
        flags[f.god],
        1.18,
      );
      if (hostile(f) && p === 1 && (!zoom || b.id === selected)) {
        const sign = resistance(b, r, f).repelled ? 1 : -1;
        const push = sign * Math.max(0, (r.time - f.arrival) / 100 - 0.5) * 0.8;
        for (let i = 0; i < 12; i++) {
          const k = i % 2 ? 1 : -1,
            u = horizontal(b) + (Math.floor(i / 2) - 2.5) * 0.31,
            v = b.z + 2.32 + push + k * (0.25 + 0.14 * Math.sin(t * 5 + i));
          const y = 0.42 + 0.04 * Math.sin(i + t * 10),
            c = flags[k === 1 ? f.god : b.owner] ?? 0xdddddd;
          for (const leg of [-1, 1])
            put(
              "pole",
              0x56352a,
              u + 0.045 * leg,
              y - 0.06,
              v + leg * 0.034 * Math.cos(t * 10 + i),
              0.075,
              0.14,
              0.08,
            );
          put("pole", c, u, y + 0.08, v, 0.21, 0.2, 0.2);
          put("ball", 0xffbe86, u, y + 0.26, v, 0.21);
          put("ball", 0x532c24, u, y + 0.32, v, 0.23, 0.14, 0.23);
          put("box", c, u, y + 0.315, v, 0.23, 0.04, 0.235);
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
  return {
    render,
    project,
    rotate: (delta: number) => {
      yaw += delta;
    },
  };
}
