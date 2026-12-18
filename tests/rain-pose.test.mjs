import { strict as assert } from "node:assert";
import { test } from "node:test";
import { stillRain } from "../src/rain-pose.ts";

test("la pluie au repos garde 22 points réels bien distribués et stables", () => {
  const points = Array.from({ length: 145 }, (_, k) => ({
    x: k,
    z: -k,
    ground: k / 30,
  }));
  const original = structuredClone(points);
  const cue = stillRain(points);
  assert.equal(cue.length, 22);
  assert.equal(new Set(cue.map((drop) => drop.x)).size, 22);
  assert.deepEqual(cue, stillRain(points));
  assert.deepEqual(points, original);
  assert.ok(cue[0].x < 7 && cue.at(-1).x > 137);
  for (const p of cue) {
    assert.equal(p.z, points[p.x].z);
    assert.ok(p.y >= points[p.x].ground + 0.6);
    assert.ok(p.y <= points[p.x].ground + 4);
  }
});

test("le repère de pluie n’invente ni points ni doublets", () => {
  assert.deepEqual(stillRain([]), []);
  const original = [
    { x: 7, z: -2, ground: 1.4 },
    { x: 3, z: 5, ground: 2 },
  ];
  assert.deepEqual(
    stillRain(original).map(({ x, z }) => [x, z]),
    [
      [7, -2],
      [3, 5],
    ],
  );
});
