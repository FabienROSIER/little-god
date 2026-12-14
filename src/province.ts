import * as T from "three";
import { island } from "./island";
import { decorate, models, batch } from "./models";
import { create, populate, type State, type Kind } from "./sim";
import { height } from "./world";
import { flags, type Land } from "./realm";

// Remote inhabitants are visual representatives. Only the realm advances their economy.
function settlement(seed: number, l: Land) {
  const s = create(seed);
  s.sites = s.sites.filter(
    (v, i) => v.kind !== "Maison" && (l.kind !== 6 || i % 4 === 0),
  );
  for (const site of s.sites) {
    if (l.kind === 3 && site.x < 0) site.kind = "Roche";
    if (l.kind === 8 && site.kind === "Arbre") site.kind = "Verger";
  }
  s.people = [];
  if (l.owner < 0) return s;
  s.level = Math.min(5, 3 + Math.floor(l.pop / 10));
  function build(kind: Kind, x: number, z: number) {
    s.sites = s.sites.filter(
      (v) => v.stock < 0 || Math.hypot(v.x - x, v.z - z) > 1.42,
    );
    s.sites.push({
      kind,
      x,
      z,
      built: 1,
      fire: 0,
      stock: -1,
      tier: s.level - 2,
    });
  }
  const lots = [
    [-2, -0.6],
    [2, -0.9],
    [2.5, 2],
    [-2.4, 2.2],
    [1.8, 4.6],
    [-1.9, 4.6],
  ];
  for (const [x, z] of lots.slice(0, Math.min(6, 1 + Math.ceil(l.pop / 6))))
    build("Maison", x, z);
  if (l.pop >= 10 || l.kind === 2) build("Champ", 5, 2.6);
  if (l.pop >= 18 || l.kind === 8) build("Sanctuaire", -5, 1.8);
  populate(s, Math.min(l.pop, 22));
  return s;
}

export function province(capital: State, l: Land) {
  const root = new T.Group(),
    seed = l.id ? (capital.seed + 7919 * l.id) >>> 0 : capital.seed;
  const { ground, water, snowCover } = island(root, seed, 72, l.kind);
  const detail = new T.Group();
  root.add(detail);
  const update = models(root),
    banner = batch(root, 120);
  let state = capital,
    key = "",
    decorated = false,
    last = -1,
    previous = false,
    wasNight = false;
  const hearth = new T.PointLight(0xff9534, 0, 2.14);
  hearth.position.set(0.1, 2.4, 1.3);
  detail.add(hearth);
  snowCover(l.kind === 7);
  function draw(zoom: boolean, t: number, day: number, dt: number) {
    const night = day < 0.49;
    const signature = [l.owner, l.pop, l.fort].join("/");
    const changed =
      key !== signature || previous !== zoom || wasNight !== night;
    if (key !== signature) {
      if (l.id) state = settlement(seed, l);
      key = signature;
    }
    if (zoom && !decorated) {
      decorate(detail, state);
      decorated = true;
    }
    detail.visible = zoom;
    if (l.id) {
      state.t = capital.t;
      if (zoom)
        state.people.forEach((p, i) => {
          const a = t * 0.44 + i * 2.39;
          p.x = Math.sin(a) * (0.65 + (i % 4) * 0.19) + Math.sin(i * 53) * 3.2;
          p.z = 3 + Math.cos(a * 0.74) * 2.1 + Math.cos(i * 21) * 0.8;
        });
    }
    if (zoom || changed || t - last > 0.7) {
      update(state, t, night, dt, l.kind === 7, !zoom);
      last = t;
    }
    previous = zoom;
    wasNight = night;
    hearth.intensity =
      l.owner < 0 ? 0 : (1 - day) * (1.7 + 0.15 * Math.sin(t * 4));
    ground.material.color.setHex(!l.id && capital.dry ? 0xffbc69 : 0xffffff);
    water.uniforms.time.value = t;
    water.uniforms.light.value = day;
    water.uniforms.coastFade.value = zoom ? 0 : 1;
    water.transparent = !zoom;
    water.depthWrite = zoom;
    banner.reset();
    if (l.owner >= 0) {
      const flag = flags[l.owner];
      const pole = height(seed, 0, -1);
      banner.put("pole", 0x56352a, 0, pole + 2, -1, 0.14, 4, 0.14);
      banner.put(
        "box",
        flag,
        0.85,
        pole + 3.5,
        -1,
        1.7,
        0.96,
        0.1,
        Math.sin(t * 3) * 0.1,
      );
      for (let i = 0; i < l.fort && l.id; i++) {
        const x = (i % 2 ? 1 : -1) * (i < 2 ? 3.7 : 5.8),
          z = i < 2 ? 5 : 0,
          y = height(seed, x, z);
        banner.put("pole", 0x96857a, x, y + 0.77, z, 1.15, 1.75, 1.15);
        banner.put("fir", flag, x, y + 2, z, 1.43, 1.27, 1.43);
        banner.put(
          "box",
          night ? 0xffb345 : 0x443135,
          x,
          y + 1,
          z + 0.49,
          0.18,
          0.38,
          0.07,
        );
      }
    }
    banner.flush();
  }
  return { root, draw };
}
