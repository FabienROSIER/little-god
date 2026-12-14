import * as T from "three";
import { batch } from "./models";
import { height, type Point } from "./world";
import type R from "@dimforge/rapier3d-compat";
const colors = [
  0xa9faff, 0xaff44a, 0xff9834, 0xffe674, 0xe6fcff, 0xff6524, 0xcdfff9,
];
export function effects(scene: T.Scene, seed: number) {
  const particles = batch(scene, 850),
    events: { q: Point; i: number; age: number; ring: T.Mesh }[] = [];
  let world: R.World | undefined;
  let bodies: { body: R.RigidBody; age: number }[] = [];
  const ready = import("@dimforge/rapier3d-compat").then(
    async ({ default: r }) => {
      await r.init();
      world = new r.World({ x: 0, y: -16, z: 0 });
      world.createCollider(
        r.ColliderDesc.cuboid(18, 0.3, 18).setTranslation(0, 0.48, 0),
      );
      return r;
    },
  );
  const ring = new T.RingGeometry(0.94, 1, 60).rotateX(-Math.PI / 2);
  const scars: { q: Point; life: number }[] = [];
  const flash = new T.PointLight(0xffcc88, 0, 10);
  scene.add(flash);
  function burst(i: number, q: Point) {
    if (i === 5) {
      if (scars.length >= 4) scars.shift();
      scars.push({ q: { x: q.x, z: q.z }, life: 18 });
    }
    const m = new T.Mesh(
      ring,
      new T.MeshBasicMaterial({
        color: colors[i],
        transparent: true,
        side: T.DoubleSide,
      }),
    );
    scene.add(m);
    events.push({ i, q: { x: q.x, z: q.z }, age: 0, ring: m });
    if ([4, 5, 6].includes(i))
      ready.then((r) => {
        if (!world) return;
        for (const { body } of bodies)
          if (
            i === 6 &&
            Math.hypot(body.translation().x - q.x, body.translation().z - q.z) <
              5
          )
            body.setLinvel({ x: 6, y: 3, z: 0 }, true);
        for (let j = 0; j < (i === 5 ? 28 : 10) && bodies.length < 64; j++) {
          const body = world.createRigidBody(
            r.RigidBodyDesc.dynamic()
              .setTranslation(
                q.x + Math.cos(j),
                height(seed, q.x, q.z) + 1,
                q.z + Math.sin(j),
              )
              .setLinvel(
                i === 6 ? 5 : Math.cos(j) * 4,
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
  let remainder = 0;
  function draw(dt: number) {
    particles.reset();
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
        scene.remove(e.ring);
        (e.ring.material as T.Material).dispose();
        events.splice(j, 1);
        continue;
      }
      e.ring.position.set(x, y, z);
      e.ring.scale.setScalar(Math.min(4, a * (i === 5 ? 8 : 3)));
      (e.ring.material as T.Material).opacity = Math.max(0, 1 - a * 0.57);
      if (i === 4 || i === 5) {
        flash.position.set(x, y + 2, z);
        flash.intensity = 120 * Math.max(0, (i === 5 ? 1 : 0.5) - a);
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
      for (let k = 0; k < (i === 0 ? 145 : 54); k++) {
        const u = (k * 0.373 + a * 0.92) % 1,
          r = (k % 13) / 5,
          angle = k * 2.4 + (i === 6 ? a * 5 : 0);
        particles.put(
          "light",
          colors[i],
          x + Math.cos(angle) * r,
          y + (i === 0 ? (1 - u) * 5 : u * 2.7),
          z + Math.sin(angle) * r,
          i === 0 ? 0.025 : 0.095,
          i === 0 ? 0.49 : 0.15,
          0.056,
        );
      }
    }
    particles.flush();
  }
  function clear() {
    for (const { ring } of events) {
      scene.remove(ring);
      (ring.material as T.Material).dispose();
    }
    events.length = 0;
    scars.length = 0;
    for (const { body } of bodies) world?.removeRigidBody(body);
    bodies = [];
    flash.intensity = 0;
  }
  return { draw, burst, ready, clear };
}
