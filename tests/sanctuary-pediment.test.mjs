import { test } from "node:test";
import assert from "node:assert/strict";
import { Raycaster, Scene, Vector3 } from "three";
import { create } from "../src/sim.ts";
import { models } from "../src/models.ts";

const shrine = {
  kind: "Sanctuaire",
  x: -4.8,
  z: 3.6,
  built: 1,
  stock: 10,
  tier: 1,
  fire: 0,
};

test("Le fronton du sanctuaire offre deux pans visibles vers le village", () => {
  const scene = new Scene();
  models(scene)(
    { ...create(13), level: 3, sites: [shrine], people: [] },
    0,
    false,
    0,
  );
  scene.updateMatrixWorld(true);
  const roof = (offset) =>
    new Raycaster(
      new Vector3(shrine.x + offset, 9, shrine.z + 0.3),
      new Vector3(0, -1, 0),
    ).intersectObjects(scene.children)[0]?.point.y;
  const ridge = roof(0.08),
    left = roof(-0.66),
    right = roof(0.66);
  assert.ok(
    Number.isFinite(ridge) && Number.isFinite(left) && Number.isFinite(right),
  );
  assert.ok(
    ridge - Math.max(left, right) > 0.28,
    "le sommet se détache du linteau plat",
  );
  assert.ok(Math.abs(left - right) < 0.001);
});
