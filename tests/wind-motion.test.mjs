import { test } from "node:test";
import assert from "node:assert/strict";
import { create, windPlan } from "../src/sim.ts";
import { WIND_CUE_LIFE, windStrokes } from "../src/wind-motion.ts";

function windOverFire() {
  const town = create(42),
    focus = { x: 0, z: 0 };
  const make = (x, z, fire = 0) => ({
    x,
    z,
    kind: "Arbre",
    fire,
    built: 1,
    tier: 1,
    stock: 5,
  });
  const fire = make(2.8, 0.8, 100),
    behind = make(2.4, 2.5),
    ahead = make(4.2, 0.8);
  town.sites = [fire, behind, ahead];
  return { town, focus, ahead };
}

test("Le souffle visible pointe dans le même sens que la propagation du Vent", () => {
  const { town, focus, ahead } = windOverFire();
  const outcome = windPlan(town, focus);
  assert.deepEqual(outcome.spread, [ahead]);
  const toward = Math.sign(ahead.x - outcome.cleared[0].x);
  const mark = windStrokes(0.13, false);
  assert.ok(mark.length >= 5);
  for (const trail of mark)
    assert.equal(Math.sign(trail.x1 - trail.x0), toward);
});

test("Le souffle traverse le sol en un seul passage et se retire", () => {
  const t0 = windStrokes(0.15, false),
    t1 = windStrokes(0.45, false);
  assert.equal(t0.length, t1.length);
  assert.deepEqual(t0.slice(0, 4), t1.slice(0, 4));
  for (let i = 4; i < t0.length; i++) assert.ok(t1[i].x0 > t0[i].x0);
  assert.equal(windStrokes(1.05, false).length, 4);
  assert.equal(windStrokes(WIND_CUE_LIFE, false).length, 0);
});

test("Le mouvement réduit ne laisse que des chevrons immobiles, sans éclair ni débris", () => {
  const a = windStrokes(0, true),
    b = windStrokes(0.55, true);
  assert.equal(a.length, 4);
  assert.deepEqual(a, b);
  assert.equal(windStrokes(WIND_CUE_LIFE, true).length, 0);
});
