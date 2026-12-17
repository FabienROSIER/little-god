import { test } from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { create } from "../src/sim.ts";
import { height } from "../src/world.ts";
import { models } from "../src/models.ts";

function snapshot(
  progress,
  { tier = 1, miniature = false, snow = false } = {},
) {
  const town = create(42),
    scene = new T.Group(),
    matrix = new T.Matrix4();
  town.people = [];
  town.sites = [
    { x: 0, z: 0, kind: "Maison", stock: 10, fire: 0, built: progress, tier },
  ];
  models(scene)(town, 0, false, 0, snow, miniature);
  const local = [];
  for (const mesh of scene.children) {
    mesh.geometry.computeBoundingBox();
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      if (Math.hypot(matrix.elements[12], matrix.elements[14]) > 1.65) continue;
      const bounds = mesh.geometry.boundingBox.clone().applyMatrix4(matrix);
      local.push({
        shape: mesh.geometry.type,
        min: bounds.min.y - height(town.seed, 0, 0),
        max: bounds.max.y - height(town.seed, 0, 0),
      });
    }
  }
  return local;
}
const roof = (parts) => parts.filter((part) => part.shape === "BufferGeometry");
const hi = (parts) => Math.max(...parts.map((part) => part.max));

test("Un chantier démarre aux fondations, grandit sans toiture et ne se couvre qu’à la fin", () => {
  for (const miniature of [false, true]) {
    const display = { miniature, snow: miniature };
    const excavation = snapshot(0.05, display),
      frame = snapshot(0.58, display);
    assert.ok(hi(excavation) > 0.16, "les fondations sont visibles au départ");
    assert.ok(hi(frame) > hi(excavation) + 0.3, "la structure grandit");
    assert.equal(roof(excavation).length, 0);
    assert.equal(roof(frame).length, 0);
    assert.equal(
      roof(snapshot(0.9, display)).length,
      1,
      "premier pan seulement",
    );
    assert.equal(
      roof(snapshot(1, display)).length,
      2,
      "toit entier à la livraison",
    );
  }
});

test("Surélever une maison conserve sa toiture et ses murs existants", () => {
  const existing = snapshot(1);
  const upgrade = snapshot(0.4, { tier: 2 });
  assert.equal(roof(upgrade).length, 2);
  assert.ok(
    hi(roof(upgrade)) >= 0.95 * hi(roof(existing)),
    "la toiture ne s’écrase pas",
  );
  assert.ok(
    upgrade.some(
      (part) => part.shape === "BoxGeometry" && part.max - part.min > 0.82,
    ),
    "de grands montants d’échafaudage signalent la surélévation",
  );
});
