import { test } from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { create } from "../src/sim.ts";
import { decorate } from "../src/models.ts";

test("L’entrée de l’île garde le dépôt identifiable par son plan ovale et son bord chaud", () => {
  const town = create(42),
    scene = new T.Group();
  decorate(scene, town, "village");
  const reference = new T.Group();
  decorate(reference, town);
  const budget = (group) =>
    group.children.map((mesh) => [mesh.geometry.type, mesh.count]);
  assert.deepEqual(budget(scene), budget(reference));
  const matrix = new T.Matrix4(),
    color = new T.Color(),
    samples = [];
  for (const mesh of scene.children) {
    if (mesh.geometry.type !== "DodecahedronGeometry") continue;
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      const x = Math.abs(matrix.elements[12]),
        z = matrix.elements[14];
      if (x >= 1.4 || z < 1.2 || z > 3.08 || matrix.elements[5] > 0.075)
        continue;
      mesh.getColorAt(i, color);
      const rgb = color.getHex();
      samples.push({ x, z, warm: ((rgb >> 16) & 255) - ((rgb >> 8) & 255) });
    }
  }
  const ends = samples.filter((point) => point.z < 1.42 || point.z > 2.85);
  const middle = samples.filter((point) => point.z > 1.45 && point.z < 2.81);
  assert.ok(
    Math.max(...ends.map((p) => p.x)) <
      0.82 * Math.max(...middle.map((p) => p.x)),
    "les deux entrées resserrent le contour autour du dépôt",
  );
  const average = (group) =>
    group.reduce((sum, p) => sum + p.warm, 0) / group.length;
  assert.ok(
    average(middle.filter((p) => p.x > 0.88)) >
      average(middle.filter((p) => p.x < 0.25)) + 15,
    "le bord chaud lit le contour même quand des habitants recouvrent le centre",
  );
});
