import * as T from "three";
import { island } from "./island";
import { decorate, models, batch } from "./models";
import type { State } from "./sim";
import { settlement, localSeed } from "./settlement";
import { height } from "./world";
import { flags, type Land } from "./realm";
import { drawWorkshop } from "./workshop-model";

export function province(capital: State, l: Land) {
  const root = new T.Group(),
    seed = localSeed(capital.seed, l.id);
  const overview = new T.Group();
  root.add(overview);
  const small = island(overview, seed, 28, l.kind);
  small.snowCover(l.kind === 7);
  small.water.uniforms.coastFade.value = 1;
  small.water.transparent = true;
  small.water.depthWrite = false;
  let close: ReturnType<typeof island> | undefined;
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

  function draw(zoom: boolean, t: number, day: number, dt: number) {
    const night = day < 0.49;
    const signature = [l.owner, l.pop, l.fort].join("/");
    const changed =
      key !== signature || previous !== zoom || wasNight !== night;
    if (key !== signature) {
      if (l.id) state = l.town ?? settlement(seed, l);
      key = signature;
    }
    if (zoom && !decorated) {
      close = island(detail, seed, 72, l.kind);
      close.snowCover(l.kind === 7);
      decorate(detail, state);
      decorated = true;
    }
    detail.visible = zoom;
    overview.visible = !zoom;
    const { ground, water } = zoom ? close! : small;
    if (l.town) state = l.town;
    if (zoom || changed || t - last > 0.7) {
      update(
        state,
        t,
        night,
        dt,
        l.kind === 7,
        !zoom,
        l.kind === 3,
        l.known && l.kind === 8,
        l.known && l.kind === 2,
        l.known && l.kind === 5,
        l.known && l.kind === 1,
      );
      last = t;
    }
    previous = zoom;
    wasNight = night;
    hearth.intensity =
      l.owner < 0 ? 0 : (1 - day) * (1.7 + 0.15 * Math.sin(t * 4));
    ground.material.color.setHex(!l.id && capital.dry ? 0xffbc69 : 0xffffff);
    water.uniforms.time.value = t;
    water.uniforms.light.value = day;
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
    drawWorkshop(banner.put, seed, l, zoom);
    banner.flush();
  }
  return { root, draw };
}
