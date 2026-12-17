import test from "node:test";
import assert from "node:assert/strict";
import { create } from "../src/sim.ts";
import { realm } from "../src/realm.ts";
import { seaRoute, seaPosition, seaDashes } from "../src/sea-route.ts";
const laneClearance = 4.2;
const positionAt = (route, p) => seaPosition(route, route.length * p);
function smallestClearance(route, center) {
  return Math.min(
    ...Array.from({ length: 501 }, (_, n) => {
      const at = positionAt(route, n / 500);
      return Math.hypot(at.x - center.x, at.z - center.z);
    }),
  );
}

test("Opale contourne Auréa à l'aller et au retour, sans modifier la durée du renfort", () => {
  const r = realm(create(678));
  const ports = r.lands.map(({ x, z }) => ({ x, z }));
  const home = ports[0];
  const direct =
    Math.abs(ports[1].x * ports[5].z - ports[1].z * ports[5].x) /
    Math.hypot(ports[1].x - ports[5].x, ports[1].z - ports[5].z);
  assert.ok(direct < 0.5);
  for (const [a, b] of [
    [1, 5],
    [5, 1],
  ]) {
    const route = seaRoute(ports, a, b);
    assert.ok(route.points.length > 2);
    assert.deepEqual(route, seaRoute(ports, a, b));
    assert.ok(smallestClearance(route, home) >= laneClearance);
    assert.ok(smallestClearance(route, { x: home.x, z: home.z + 3.55 }) >= 2);
    const start = positionAt(route, 0),
      end = positionAt(route, 1);
    assert.ok(
      Math.abs(Math.hypot(start.x - ports[a].x, start.z - ports[a].z) - 4.12) <
        0.001,
    );
    assert.ok(
      Math.abs(Math.hypot(end.x - ports[b].x, end.z - ports[b].z) - 4.12) <
        0.001,
    );
  }
  assert.deepEqual(
    seaRoute(ports, 5, 1).points,
    seaRoute(ports, 1, 5).points.slice().reverse(),
  );
  assert.equal(r.time, 0);
  assert.deepEqual(r.ships, []);
});

test("Cendre et Sylve restent reliées en ligne droite quand rien ne barre la route", () => {
  const ports = realm(create(678)).lands.map(({ x, z }) => ({ x, z }));
  const route = seaRoute(ports, 3, 5);
  assert.equal(route.points.length, 2);
  const [a, b] = route.points;
  const mid = positionAt(route, 0.5);
  assert.ok(Math.abs(mid.x - (a.x + b.x) / 2) < 1e-8);
  assert.ok(Math.abs(mid.z - (a.z + b.z) / 2) < 1e-8);
  assert.ok(smallestClearance(route, ports[0]) > laneClearance);
});

test("La prévision et les éléments du pointillé suivent exactement les mêmes tronçons que le navire", () => {
  const ports = realm(create(678)).lands.map(({ x, z }) => ({ x, z }));
  const route = seaRoute(ports, 1, 5);
  const guides = seaDashes(route, 0.4);
  assert.ok(guides.length > 0 && guides.length <= 4);
  for (const guide of guides) {
    const pose = seaPosition(route, guide.offset);
    assert.equal(pose.x, guide.x);
    assert.equal(pose.z, guide.z);
    assert.equal(pose.angle, guide.angle);
    assert.ok(guide.offset - guide.length / 2 >= pose.from - 1e-8);
    assert.ok(guide.offset + guide.length / 2 <= pose.to + 1e-8);
  }
});
