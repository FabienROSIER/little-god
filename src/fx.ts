import * as T from "three";
import { batch } from "./models";
import { height, type Point } from "./world";
import type { State } from "./sim";
import type { TradeReceipt } from "./realm";
import { deliveryMotion, parcelPose } from "./delivery-motion";
import { WIND_CUE_LIFE, windStrokes } from "./wind-motion";
import type R from "@dimforge/rapier3d-compat";
import { impactRadius, SITE_AREA } from "./spell-area";
import { stillRain, type RainSample } from "./rain-pose";
const colors = [0xa9faff, 0xaff44a, 0xff9834, 0xffe674, 0xe6fcff, 0xff6524];
export type DebrisStatus = "loading" | "ready" | "fallback";
export function effects(
  scene: T.Scene,
  seed: number,
  hideTradeLabel: () => void,
  reportDebris: (status: DebrisStatus) => void,
) {
  const particles = batch(scene, 850),
    events: {
      q: Point;
      i: number;
      age: number;
      ring: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>;
      footprint: boolean;
      rain?: RainSample[];
      restingRain?: ReturnType<typeof stillRain>;
    }[] = [];
  const gusts: { q: Point; age: number }[] = [];
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  let world: R.World | undefined;
  let bodies: { body: R.RigidBody; age: number }[] = [];
  let ready: Promise<typeof R | undefined> | undefined;
  function preloadDebris() {
    if (ready) return;
    reportDebris("loading");
    ready = import("@dimforge/rapier3d-compat")
      .then(async ({ default: r }) => {
        await r.init();
        const physics = new r.World({ x: 0, y: -16, z: 0 });
        try {
          physics.createCollider(
            r.ColliderDesc.cuboid(18, 0.3, 18).setTranslation(0, 0.48, 0),
          );
        } catch (error) {
          physics.free();
          throw error;
        }
        world = physics;
        reportDebris("ready");
        return r;
      })
      .catch((error: unknown) => {
        // Bouncing debris is optional; the spell and its base effects are not.
        reportDebris("fallback");
        console.warn(
          "Les débris 3D optionnels n’ont pas pu être chargés.",
          error,
        );
        return undefined;
      });
  }
  const ring = new T.RingGeometry(0.94, 1, 60).rotateX(-Math.PI / 2);
  const scars: { q: Point; life: number }[] = [];
  const flash = new T.PointLight(0xffcc88, 0, 10);
  scene.add(flash);
  function footprint(q: Point, radius: number) {
    const outline = new T.RingGeometry(
      radius - 0.06,
      radius + 0.06,
      64,
    ).rotateX(-Math.PI / 2);
    const attr = outline.attributes.position;
    for (let j = 0; j < attr.count; j++) {
      const x = q.x + attr.getX(j),
        z = q.z + attr.getZ(j);
      attr.setXYZ(j, x, Math.max(0.08, height(seed, x, z)) + 0.09, z);
    }
    attr.needsUpdate = true;
    outline.computeBoundingSphere();
    return outline;
  }
  function release(e: (typeof events)[number]) {
    scene.remove(e.ring);
    e.ring.material.dispose();
    if (e.footprint) e.ring.geometry.dispose();
  }
  function burst(i: number, q: Point) {
    if (i === 6) {
      if (gusts.length >= 3) gusts.shift();
      gusts.push({ q: { x: q.x, z: q.z }, age: 0 });
      if (!reduced.matches)
        for (const { body } of bodies) {
          const p = body.translation();
          if (Math.hypot(p.x - q.x, p.z - q.z) < 5)
            body.setLinvel({ x: 6, y: 3, z: 0 }, true);
        }
      return;
    }
    if (i === 5) {
      if (scars.length >= 4) scars.shift();
      scars.push({ q: { x: q.x, z: q.z }, life: 18 });
    }
    const radius = impactRadius(i);
    const isArea = radius !== undefined;
    if (events.length >= 12) release(events.shift()!);
    const m = new T.Mesh(
      isArea ? footprint(q, radius) : ring,
      new T.MeshBasicMaterial({
        color: colors[i],
        transparent: true,
        side: T.DoubleSide,
        depthWrite: false,
      }),
    );
    scene.add(m);
    events.push({
      i,
      q: { x: q.x, z: q.z },
      age: 0,
      ring: m,
      footprint: isArea,
      rain:
        i === 0
          ? Array.from({ length: 145 }, (_, k) => {
              const r = Math.sqrt((k + 0.5) / 145) * SITE_AREA;
              const x = q.x + Math.cos(k * 2.4) * r;
              const z = q.z + Math.sin(k * 2.4) * r;
              return { x, z, ground: Math.max(0.08, height(seed, x, z)) };
            })
          : undefined,
    });
    // If physics was not ready at impact, show only the base effects. Do not
    // queue debris for an impact the player has already seen.
    if ((i === 4 || i === 5) && world)
      void ready?.then((r) => {
        if (!r || !world) return;
        for (let j = 0; j < (i === 5 ? 28 : 10) && bodies.length < 64; j++) {
          const body = world.createRigidBody(
            r.RigidBodyDesc.dynamic()
              .setTranslation(
                q.x + Math.cos(j),
                height(seed, q.x, q.z) + 1,
                q.z + Math.sin(j),
              )
              .setLinvel(
                Math.cos(j) * 4,
                3 + Math.random() * 6,
                Math.sin(j) * 4,
              ),
          );
          world.createCollider(
            r.ColliderDesc.ball(0.105).setRestitution(0.5),
            body,
          );
          bodies.push({ body, age: 0 });
        }
      });
  }
  const receipts = deliveryMotion();
  // One short-lived parcel on the outer edge of the real delivery court.
  const tradeSpot = { x: 0.88, z: 2.92 };
  const tradeGround = height(seed, tradeSpot.x, tradeSpot.z) + 0.04;
  let tradeAge = Infinity;
  let trade: (TradeReceipt & { deliveries: number }) | undefined;
  function receiveTrade(receipt: TradeReceipt) {
    // All ships credited in this frame use a single visual and real total.
    const prior = tradeAge === 0 ? trade : undefined;
    trade = {
      ...receipt,
      deliveries: 1 + (prior?.deliveries ?? 0),
      food: receipt.food + (prior?.food ?? 0),
      wood: receipt.wood + (prior?.wood ?? 0),
      stone: receipt.stone + (prior?.stone ?? 0),
      gold: receipt.gold + (prior?.gold ?? 0),
      glory: receipt.glory + (prior?.glory ?? 0),
    };
    tradeAge = 0;
  }
  function resetTradeReceipt() {
    trade = undefined;
    tradeAge = Infinity;
    hideTradeLabel();
  }
  function resetDeliveries() {
    receipts.reset();
    resetTradeReceipt();
  }
  function drawTrade(dt: number, worldPerPixel: number) {
    if (!trade) return;
    if ((tradeAge += dt) >= 2.85) {
      resetTradeReceipt();
      return;
    }
    const { x, z } = tradeSpot;
    const k = Math.min(1.58, Math.max(0.9, worldPerPixel * 22));
    const settle = reduced.matches
      ? 0
      : 0.17 * Math.max(0, 1 - tradeAge / 0.27) ** 2;
    const y = tradeGround + settle + 0.2 * k;
    const put = particles.put;
    put("box", 0xbc7544, x, y, z, 0.7 * k, 0.38 * k, 0.48 * k);
    put("box", 0xe7b47c, x, y + 0.19 * k, z, 0.73 * k, 0.065 * k, 0.5 * k);
    for (const edge of [-1, 1])
      put(
        "box",
        0x2d6871,
        x + edge * 0.2 * k,
        y + 0.006 * k,
        z,
        0.09 * k,
        0.44 * k,
        0.52 * k,
      );
  }
  let remainder = 0;
  function draw(dt: number, village?: State, worldPerPixel = 0) {
    particles.reset();
    if (village) drawTrade(dt, worldPerPixel);
    for (let i = gusts.length - 1; i >= 0; i--) {
      const gust = gusts[i];
      if ((gust.age += dt) >= WIND_CUE_LIFE) {
        gusts.splice(i, 1);
        continue;
      }
      for (const { x0, z0, x1, z1, wide } of windStrokes(
        gust.age,
        reduced.matches,
      )) {
        if (wide < 0.005) continue;
        const x = gust.q.x + (x0 + x1) / 2,
          z = gust.q.z + (z0 + z1) / 2;
        const h0 = Math.max(0.08, height(seed, gust.q.x + x0, gust.q.z + z0)),
          h1 = Math.max(0.08, height(seed, gust.q.x + x1, gust.q.z + z1)),
          ground = Math.max(0.08, height(seed, x, z));
        const w = Math.min(0.15, Math.max(wide, worldPerPixel * 1.35));
        const y = Math.max(ground, (h0 + h1) / 2) + 0.26,
          d = Math.hypot(x1 - x0, z1 - z0),
          rise = h1 - h0,
          yaw = Math.atan2(z0 - z1, x1 - x0),
          slope = Math.atan2(rise, d);
        const length = Math.hypot(d, rise);
        particles.put(
          "tile",
          0x397e78,
          x,
          y,
          z,
          length,
          0.045,
          w * 1.85,
          yaw,
          slope,
        );
        particles.put(
          "tile",
          0xe2ffed,
          x,
          y + 0.032,
          z,
          length * 0.96,
          0.031,
          w,
          yaw,
          slope,
        );
      }
    }
    // At most twelve instances, all sharing the same existing low-poly shape.
    // No extra draw per villager, label, texture or particle physics.
    for (const p of receipts.frame(village, dt)) {
      const pose = parcelPose(p, reduced.matches);
      const k = pose.scale * Math.max(0.82, Math.min(1.48, worldPerPixel * 22));
      const x = p.x + p.dx * pose.along,
        z = p.z + p.dz * pose.along;
      const y = p.ground + pose.lift;
      const put = particles.put;
      if (p.kind === "Arbre") {
        for (const side of [-1, 1]) {
          put(
            "stone",
            0x9a5a32,
            x,
            y,
            z + side * 0.079 * k,
            0.61 * k,
            0.18 * k,
            0.19 * k,
          );
          put(
            "stone",
            0xf0c27e,
            x + 0.263 * k,
            y,
            z + side * 0.079 * k,
            0.09 * k,
            0.135 * k,
            0.15 * k,
          );
        }
      } else if (p.kind === "Roche") {
        put(
          "stone",
          0x75889b,
          x - 0.09 * k,
          y,
          z,
          0.39 * k,
          0.26 * k,
          0.33 * k,
          0.6,
        );
        put(
          "stone",
          0xb5c4c6,
          x + 0.12 * k,
          y + 0.07 * k,
          z - 0.04 * k,
          0.32 * k,
          0.24 * k,
          0.28 * k,
          1.8,
        );
      } else {
        put("stone", 0xac7948, x, y, z, 0.46 * k, 0.22 * k, 0.38 * k);
        put(
          "stone",
          p.kind === "Champ" ? 0xe9bb55 : 0xe26538,
          x - 0.07 * k,
          y + 0.12 * k,
          z,
          0.23 * k,
          0.18 * k,
          0.22 * k,
        );
        put(
          "stone",
          p.kind === "Champ" ? 0xe9bb55 : 0xe88e40,
          x + 0.08 * k,
          y + 0.12 * k,
          z,
          0.22 * k,
          0.16 * k,
          0.19 * k,
        );
      }
    }
    for (let n = scars.length - 1; n >= 0; n--) {
      const scar = scars[n];
      if ((scar.life -= dt) <= 0) {
        scars.splice(n, 1);
        continue;
      }
      const size = Math.min(1, scar.life / 5);
      for (let j = 0; j < 90; j++) {
        const radius = Math.sqrt(j / 90) * 2 * size;
        const x = scar.q.x + radius * Math.cos(j * 2.4),
          z = scar.q.z + radius * Math.sin(j * 2.4);
        const y = height(seed, x, z);
        if (y > 0.05)
          particles.put(
            "stone",
            j > 68 ? 0x76402a : 0x493333,
            x,
            y + 0.035,
            z,
            0.74 * size,
            (j > 68 ? 0.45 : 0.11) * size,
            0.71 * size,
            j,
          );
      }
    }
    flash.intensity = 0;
    if (world) {
      remainder += dt;
      while (remainder >= 1 / 60) {
        world.step();
        remainder -= 1 / 60;
      }
      bodies = bodies.filter((d) => {
        if ((d.age += dt) > 2.35) {
          world!.removeRigidBody(d.body);
          return false;
        }
        const p = d.body.translation();
        particles.put(
          "stone",
          0x94563e,
          p.x,
          p.y,
          p.z,
          0.23,
          0.27,
          0.25,
          d.age * 6,
        );
        return true;
      });
    }
    for (let j = events.length - 1; j >= 0; j--) {
      const e = events[j],
        {
          q: { x, z },
          i,
        } = e,
        a = (e.age += dt),
        y = height(seed, x, z) + 0.16;
      if (a > 2.5) {
        release(e);
        events.splice(j, 1);
        continue;
      }
      if (!e.footprint) {
        e.ring.position.set(x, y, z);
        e.ring.scale.setScalar(Math.min(4, a * 3));
      }
      e.ring.material.opacity = e.footprint
        ? Math.min(0.9, Math.max(0, (1.45 - a) * 0.98))
        : Math.max(0, 1 - a * 0.57);
      if ((i === 4 || i === 5) && !reduced.matches) {
        flash.position.set(x, y + 2, z);
        flash.intensity = 72 * Math.max(0, (i === 5 ? 1 : 0.5) - a);
      }
      if (i === 0)
        for (let k = -2; k < 3; k++)
          particles.put(
            "ball",
            0x8194ab,
            x + k * 0.85,
            y + 5.25,
            z,
            2,
            1.45 - Math.abs(k) * 0.32,
            2,
          );
      if (i === 5 && a > 0.22) {
        const u = a - 0.22;
        for (let k = 0; k < 23; k++) {
          const d = 1.4 * Math.min(1, u * 2),
            h = (k % 5) * u;
          particles.put(
            u < 0.8 ? "light" : "stone",
            u < 0.8 ? (k % 2 ? 0xff7019 : 0xffdd66) : 0x826966,
            x + d * Math.cos(k),
            y + h,
            z + d * Math.sin(k),
            Math.min(1.45, u * 5) * Math.max(0, 1.5 - u * 0.67),
          );
        }
      }
      if (i === 5 && a < 0.32)
        particles.put(
          "light",
          0xff9534,
          x + (a - 0.32) * 9,
          y + (0.32 - a) * 24,
          z,
          1.7,
        );
      if (i === 4 && a < 0.48)
        for (let k = 0; k < 52; k++)
          particles.put(
            "light",
            0xf3ffff,
            x + 0.19 * Math.sin(k * 0.65 + a * 40),
            y + k * 0.19,
            z,
            0.153,
            0.39,
            0.17,
          );
      if (e.rain && reduced.matches) {
        e.restingRain ??= stillRain(e.rain);
        const width = Math.max(0.055, Math.min(0.1, worldPerPixel * 1.05));
        for (const { x, y, z } of e.restingRain)
          particles.put("light", colors[0], x, y, z, width, 0.4, 0.064);
        continue;
      }
      for (let k = 0; k < (e.rain?.length ?? 54); k++) {
        const u = (k * 0.373 + a * 0.92) % 1;
        const r = (k % 13) / 5;
        const angle = k * 2.4;
        const drop = e.rain?.[k];
        const px = drop?.x ?? x + Math.cos(angle) * r;
        const pz = drop?.z ?? z + Math.sin(angle) * r;
        const ground = drop?.ground ?? y;
        particles.put(
          "light",
          colors[i],
          px,
          ground + (i === 0 ? (1 - u) * 4.8 + 0.22 : u * 2.7),
          pz,
          i === 0 ? 0.032 : 0.095,
          i === 0 ? 0.36 : 0.15,
          0.056,
        );
      }
    }
    particles.flush();
  }
  function clear() {
    resetDeliveries();
    for (const event of events) release(event);
    events.length = 0;
    gusts.length = 0;
    scars.length = 0;
    for (const { body } of bodies) world?.removeRigidBody(body);
    bodies = [];
    flash.intensity = 0;
  }
  return {
    draw,
    burst,
    preloadDebris,
    clear,
    resetDeliveries,
    receiveTrade,
    resetTradeReceipt,
    tradeReceipt: () => trade,
    tradeSpot,
  };
}
