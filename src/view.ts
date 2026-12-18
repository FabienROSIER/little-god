import { lightCycle, sunlight } from "./lighting";
import { apparitions } from "./guardian";
import type { Trial } from "./trial";
import * as T from "three";
import { island } from "./island";
import { decorate, models } from "./models";
import { effects, type DebrisStatus } from "./fx";
import type { State, Person, Site } from "./sim";
import { height, type Point } from "./world";
import {
  cameraLead,
  constructionCamera,
  type ConstructionCamera,
} from "./construction-camera.ts";
export function view(
  s: State,
  canvas: HTMLCanvasElement,
  tap: (q: Point | undefined, p?: Person | Site, inspectOnly?: Site) => void,
  reportDebris: (status: DebrisStatus) => void,
) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: "high-performance",
  });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 140);
  scene.background = new T.Color(0x56b9cf);
  const hemi = new T.HemisphereLight(0xfffaff, 0xf6b585, 1.65),
    sun = new T.DirectionalLight(0xffefcb, 2.04);
  sun.position.set(-9, 16, 6);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, {
    left: -14,
    right: 14,
    top: 14,
    bottom: -14,
    near: 0.1,
    far: 48,
  });
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.026;
  const hearth = new T.PointLight(0xff8e32, 0, 6);
  hearth.position.set(0.1, 2.4, 1.3);
  scene.add(hemi, sun, hearth);
  const { ground, water, snowCover } = island(scene, s.seed);
  decorate(scene, s, "village");
  const cargo = document.querySelector<HTMLElement>("#trade-receipt")!,
    cargoTitle = cargo.querySelector("strong")!,
    cargoAmount = cargo.querySelector("span")!;
  const update = models(scene),
    fx = effects(
      scene,
      s.seed,
      () => {
        cargo.hidden = true;
      },
      reportDebris,
    );
  let shownTrade: ReturnType<typeof fx.tradeReceipt>;
  let cargoWidth = 0;
  let angle = 0.1,
    tilt = 0.84,
    span = 21,
    cx = 0,
    cz = 0,
    clock = 0,
    ratio = 1.5,
    mode = 0,
    slow = 0;
  const clamp = (v: number, l: number, h: number) =>
    Math.max(l, Math.min(v, h));
  let overview = true,
    transition = false;
  let constructionMove:
    | { from: ConstructionCamera; end: ConstructionCamera; time: number }
    | undefined;
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let shadowDirty = true;
  let frozenShadow:
    | {
        world: State;
        tick: number;
        x: number;
        z: number;
        angle: number;
        tilt: number;
        size: number;
      }
    | undefined;
  function invalidateShadows() {
    shadowDirty = true;
  }
  function resize() {
    invalidateShadows();
    if (overview) span = Math.max(23, (21 * innerHeight) / innerWidth);

    renderer.setPixelRatio(Math.min(devicePixelRatio, ratio));
    renderer.setSize(innerWidth, innerHeight, false);
  }
  function adapt(dt: number) {
    if (mode || !dt) return;
    slow =
      dt > 0.038
        ? Math.max(0, slow) + 1
        : dt < 0.022
          ? Math.min(0, slow) - 1
          : 0;
    if ((slow >= 20 && ratio > 0.85) || (slow <= -240 && ratio < 1.5)) {
      ratio = Math.max(0.85, Math.min(1.5, ratio + (slow > 0 ? -0.25 : 0.125)));
      slow = 0;
      renderer.setPixelRatio(Math.min(devicePixelRatio, ratio));
    }
  }
  function quality(n: number) {
    slow = 0;
    mode = n;
    ratio = [1.5, 0.85, 2][n];
    sun.castShadow = n !== 1;
    resize();
  }
  resize();
  window.addEventListener("resize", resize);
  document.addEventListener("visibilitychange", invalidateShadows);
  reducedMotion.addEventListener("change", invalidateShadows);
  let shadowTimer = 0;
  renderer.shadowMap.autoUpdate = false;
  const ray = new T.Raycaster(),
    pointers = new Map<number, Point>();
  let start: Point = { x: 0, z: 0 },
    when = 0,
    drag = false;
  const point = (e: PointerEvent) => ({ x: e.clientX, z: e.clientY });
  function pan(dx: number, dy: number) {
    overview = false;
    transition = false;
    const c = Math.cos(angle),
      v = Math.sin(angle);
    cx = clamp(cx + (span * (-dx * c + dy * v)) / innerHeight, -9, 9);
    cz = clamp(cz + (span * (dx * v - dy * c)) / innerHeight, -8, 8);
  }
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, point(e));
    start = point(e);
    when = performance.now();
    drag = pointers.size > 1 || e.button !== 0;
  };
  canvas.onpointermove = (e) => {
    const old = pointers.get(e.pointerId);
    if (!old) return;
    const p = point(e),
      dx = p.x - old.x,
      dy = p.z - old.z;
    if (Math.hypot(p.x - start.x, p.z - start.z) > 7) drag = true;
    if (drag) {
      transition = false;
      constructionMove = undefined;
    }
    if (pointers.size === 2) {
      const other = [...pointers.values()].find((v) => v !== old)!;
      span = clamp(
        (span * Math.hypot(old.x - other.x, old.z - other.z)) /
          Math.max(1, Math.hypot(p.x - other.x, p.z - other.z)),
        4,
        44,
      );
      pan(dx / 2, dy / 2);
    } else if (drag) {
      if (e.buttons === 2 || e.shiftKey) pan(dx, dy);
      else {
        angle -= dx * 0.008;
        tilt = clamp(tilt + dy * 0.005, 0.42, 1.42);
      }
    }
    pointers.set(e.pointerId, p);
  };
  canvas.onpointercancel = (e) => {
    drag = true;
    pointers.delete(e.pointerId);
  };
  canvas.onpointerup = (e) => {
    if (
      !pointers.delete(e.pointerId) ||
      drag ||
      performance.now() - when > 420 ||
      Math.hypot(e.clientX - start.x, e.clientY - start.z) > 7
    )
      return;
    ray.setFromCamera(
      new T.Vector2(
        (e.clientX / innerWidth) * 2 - 1,
        1 - (e.clientY / innerHeight) * 2,
      ),
      camera,
    );
    const hit = ray.intersectObject(ground)[0];
    // Visible water extends past the terrain used for aiming.
    if (!hit) return tap(undefined);
    let pick: Site | Person | undefined,
      best = 1;
    for (const v of [...s.people, ...s.sites]) {
      if (
        "kind" in v &&
        (v.stock < 0 || !["Maison", "Champ", "Sanctuaire"].includes(v.kind))
      )
        continue;
      const npc = "name" in v;
      const center = new T.Vector3(
        v.x,
        height(s.seed, v.x, v.z) + (npc ? 0.4 : v.built * 0.95),
        v.z,
      ).project(camera);
      const score =
        Math.hypot(
          ((center.x + 1) * innerWidth) / 2 - e.clientX,
          ((1 - center.y) * innerHeight) / 2 - e.clientY,
        ) / Math.max(npc ? 13 : 18, ((npc ? 0.53 : 1.04) * innerHeight) / span);
      if (score < best) {
        best = score;
        pick = v;
      }
    }
    tap(hit.point, pick, pick ? undefined : orchardAt(e.clientX, e.clientY));
  };
  function orchardAt(x: number, y: number) {
    // At low tilt the ray through the leaves can hit terrain behind the tree.
    // Test the visible crown for inspection only, after villagers/buildings.
    const center = new T.Vector3(),
      px = innerHeight / span;
    let nearest: Site | undefined;
    let best = 1;
    for (const [i, site] of s.sites.entries()) {
      if (site.kind !== "Verger" || site.stock < 0 || site.built <= 0) continue;
      const scale = (0.7 + ((i * 37) % 31) * 0.014) * site.built;
      center
        .set(site.x, height(s.seed, site.x, site.z) + 0.95 * scale, site.z)
        .project(camera);
      const dx =
          (((center.x + 1) * innerWidth) / 2 - x) / Math.max(14, scale * px),
        dy =
          (((1 - center.y) * innerHeight) / 2 - y) /
          Math.max(12, 0.62 * scale * px);
      const score = Math.hypot(dx, dy);
      if (score < best) {
        best = score;
        nearest = site;
      }
    }
    return nearest;
  }
  window.addEventListener("keydown", (e) => {
    if (
      document.querySelector(
        "dialog[open],#arena:not([hidden]),#atlas:not([hidden])",
      )
    )
      return;
    if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "-", "+"].includes(e.key))
      constructionMove = undefined;
    if (e.key === "ArrowLeft") angle += 0.14;
    if (e.key === "ArrowRight") angle -= 0.14;
    if (["ArrowUp", "ArrowDown", "-", "+"].includes(e.key)) {
      overview = false;
      transition = false;
    }
    if (e.key === "ArrowUp" || e.key === "+") span = Math.max(4, span * 0.88);
    if (e.key === "ArrowDown" || e.key === "-")
      span = Math.min(48, span * 1.14);
  });
  canvas.oncontextmenu = (e) => e.preventDefault();
  canvas.onwheel = (e) => {
    constructionMove = undefined;
    overview = false;
    transition = false;
    e.preventDefault();
    span = clamp(span * Math.exp(e.deltaY * 0.0012), 4, 44);
  };
  function viewConstruction(site: Site) {
    const end = constructionCamera(s, site, angle, span, tilt);
    transition = false;
    overview = false;
    if (reducedMotion.matches) {
      constructionMove = undefined;
      ({ x: cx, z: cz, tilt } = end);
    } else {
      constructionMove = { from: { x: cx, z: cz, tilt }, end, time: 0 };
    }
  }
  function home() {
    constructionMove = undefined;
    overview = true;
    transition = false;
    cx = cz = 0;
    angle = 0.05;
    tilt = 0.85;
    span = Math.max(23, (21 * innerHeight) / innerWidth);
  }
  home();
  let selected: Site | Person | undefined;
  const halo = new T.Mesh(
    new T.RingGeometry(0.85, 1, 48).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({
      color: 0xffe68d,
      side: T.DoubleSide,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    }),
  );
  scene.add(halo);
  const drawThreats = apparitions(scene, s.seed);
  const projected = new T.Vector3();
  function project(p: Point) {
    projected.set(p.x, height(s.seed, p.x, p.z) + 0.68, p.z).project(camera);
    return [
      ((1 + projected.x) * innerWidth) / 2,
      ((1 - projected.y) * innerHeight) / 2,
    ];
  }
  function drawTradeLabel() {
    const receipt = fx.tradeReceipt();
    if (!receipt) return;
    const [x, y] = project(fx.tradeSpot);
    // Do not float the name over the HUD when the player aims the camera off the court.
    if (x < 18 || x > innerWidth - 18 || y < 97 || y > innerHeight - 92) {
      cargo.hidden = true;
      return;
    }
    const rewritten = shownTrade !== receipt;
    if (rewritten) {
      shownTrade = receipt;
      cargoTitle.textContent =
        receipt.deliveries === 1
          ? "Fret · " + receipt.name
          : receipt.deliveries + " frets reçus";
      cargoAmount.textContent = [
        receipt.food && "+" + receipt.food + " vivres",
        receipt.wood && "+" + receipt.wood + " bois",
        receipt.stone && "+" + receipt.stone + " pierres",
        receipt.gold && "+" + receipt.gold + " or",
        receipt.glory && "+" + receipt.glory + " ferveur",
      ]
        .filter(Boolean)
        .join(" · ");
    }
    if (cargo.hidden || rewritten) {
      cargo.hidden = false;
      cargoWidth = cargo.offsetWidth;
    }
    const left = innerWidth - x < cargoWidth + 16;
    cargo.classList.toggle("left", left);
    cargo.style.left = Math.round(x + (left ? -11 : 11)) + "px";
    cargo.style.top = Math.round(y) + "px";
  }
  function render(
    dt: number,
    title: boolean,
    paused: boolean,
    ui: boolean,
    run?: Trial,
    world = s,
    snow = false,
  ) {
    halo.visible = ui && !!selected;
    if (selected && ui) {
      const { x, z } = selected;
      halo.position.set(x, height(s.seed, x, z) + 0.13, z);
      halo.scale.setScalar(
        ("name" in selected ? 0.48 : 1.26) + 0.06 * Math.sin(clock * 4),
      );
    }
    const aspect = innerWidth / innerHeight;
    if (transition) {
      const blend = reducedMotion.matches ? 1 : 1 - Math.exp(-7 * dt);
      const goal = overview
        ? Math.max(23, 21 / aspect)
        : Math.max(7.5, 6.6 / aspect);
      const goalTilt = overview ? 0.85 : 0.57,
        goalZ = overview ? 0 : 1;
      span += (goal - span) * blend;
      angle += (0.05 - angle) * blend;
      tilt += (goalTilt - tilt) * blend;
      cx *= 1 - blend;
      cz += (goalZ - cz) * blend;
      // A focused worksite may already have the overview's zoom, not its pose.
      if (Math.max(
        Math.abs(span - goal), Math.abs(angle - 0.05),
        Math.abs(tilt - goalTilt), Math.abs(cx), Math.abs(cz - goalZ),
      ) < 0.01) {
        span = goal;
        angle = 0.05;
        tilt = goalTilt;
        cx = 0;
        cz = goalZ;
        transition = false;
      }
    }
    if (constructionMove) {
      const { from, end } = constructionMove;
      const progress = reducedMotion.matches
        ? 1
        : Math.min(1, (constructionMove.time += dt) / 0.28);
      const mix = progress * progress * (3 - 2 * progress);
      cx = from.x + (end.x - from.x) * mix;
      cz = from.z + (end.z - from.z) * mix;
      tilt = from.tilt + (end.tilt - from.tilt) * mix;
      if (progress === 1) constructionMove = undefined;
    }
    if (!paused) clock += dt;
    const wide = aspect > 1.13;
    const fixed = run || snow;
    const size = fixed
      ? Math.max(18, 21 / aspect)
      : title
        ? wide
          ? Math.max(21, 35 / aspect)
          : Math.max(28, 23 / aspect)
        : span;
    const a = fixed ? 0 : title ? 0.18 + 0.12 * Math.sin(clock * 0.16) : angle,
      b = fixed ? 0.98 : title ? 0.76 : tilt;
    const offset = title && wide ? -size * aspect * 0.177 : 0;
    const x = fixed
        ? 0
        : title
          ? offset * Math.cos(a)
          : cx + Math.sin(a) * size * cameraLead,
      z = fixed
        ? 1.75
        : title
          ? -offset * Math.sin(a) + (wide ? 0 : 4)
          : cz + Math.cos(a) * size * cameraLead;
    camera.position.set(
      x + Math.sin(a) * Math.cos(b) * 46,
      46 * Math.sin(b),
      z + Math.cos(a) * Math.cos(b) * 46,
    );
    camera.lookAt(x, 0, z);
    camera.left = (-size * aspect) / 2;
    camera.right = -camera.left;
    camera.top = size / 2;
    camera.bottom = -size / 2;
    camera.updateProjectionMatrix();
    const day = snow ? 0.48 : run ? 0.38 : title ? 1 : sunlight(s.t);
    lightCycle(sun, hemi, day, !title && !fixed && !world.sites.some((site) => site.fire > 0));
    hearth.intensity = (1 - day) * (14 + Math.sin(clock * 4));
    water.uniforms.time.value = clock;
    water.uniforms.light.value = day;
    ground.material.color.setHex(snow ? 0x9ddfff : s.dry ? 0xffbc69 : 0xffffff);
    if (snow) {
      hemi.color.setHex(0xbde9ff);
      hemi.intensity = 2.2;
      hearth.intensity = 22;
    }
    snowCover(snow);
    update(world, clock, day < 0.49, paused ? 0 : dt, snow);
    drawThreats(run, clock, snow);
    fx.draw(
      paused ? 0 : dt,
      !title && !fixed ? world : undefined,
      size / innerHeight,
    );
    if (paused && ui && !title && !fixed && !transition) {
      // Paused models and effects do not advance. Zoom can still change their
      // size, and a restored village or a modal action can change the scene.
      if (
        shadowDirty ||
        frozenShadow?.world !== world ||
        frozenShadow.tick !== world.t ||
        frozenShadow.x !== x ||
        frozenShadow.z !== z ||
        frozenShadow.angle !== a ||
        frozenShadow.tilt !== b ||
        frozenShadow.size !== size
      ) {
        renderer.shadowMap.needsUpdate = true;
        frozenShadow = { world, tick: world.t, x, z, angle: a, tilt: b, size };
        shadowDirty = false;
        shadowTimer = 0;
      }
    } else {
      frozenShadow = undefined;
      shadowTimer -= dt;
      if (shadowTimer <= 0) {
        renderer.shadowMap.needsUpdate = true;
        shadowTimer = mode === 2 ? 0 : 0.1;
      }
    }
    renderer.render(scene, camera);
    if (ui && !fixed) drawTradeLabel();
  }
  return {
    render,
    adapt,
    renderer,
    shadows: () => mode !== 1,
    project,
    fx,
    home,
    quality,
    invalidateShadows,
    viewConstruction,
    toggle: () => {
      constructionMove = undefined;
      angle = Math.atan2(Math.sin(angle), Math.cos(angle));
      overview = !overview;
      transition = true;
    },
    wide: () => overview,
    highlight: (p?: Site | Person) => (selected = p),
  };
}
