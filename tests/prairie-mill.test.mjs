import { test } from "node:test";
import assert from "node:assert/strict";
import { Scene, Color, Matrix4, Vector3 } from "three";
import { models } from "../src/models.ts";
import { generate } from "../src/realm.ts";
import { localSeed, settlement } from "../src/settlement.ts";
import { height } from "../src/world.ts";

function mill(s, prairie, miniature = false) {
  const scene = new Scene();
  models(scene)(s, 0, false, 0, false, miniature, false, false, prairie);
  const position = new Vector3(),
    scale = new Vector3();
  const field = s.sites.find((v) => v.kind === "Champ");
  let foot,
    instances = 0,
    triangles = 0,
    batches = 0;
  for (const mesh of scene.children) {
    if (!mesh.count) continue;
    batches++;
    instances += mesh.count;
    triangles +=
      (mesh.count *
        (mesh.geometry.index?.count ??
          mesh.geometry.attributes.position.count)) /
      3;
    for (let i = 0; i < mesh.count; i++) {
      const color = new Color();
      mesh.getColorAt(i, color);
      if (
        color.getHex() !== 0xffe4ad ||
        mesh.geometry.type !== "CylinderGeometry"
      )
        continue;
      const matrix = new Matrix4();
      mesh.getMatrixAt(i, matrix);
      position.setFromMatrixPosition(matrix);
      scale.setFromMatrixScale(matrix);
      if (
        Math.hypot(position.x - field.x, position.z - field.z) > 1.42 ||
        Math.abs(scale.x - 0.79) > 0.005
      )
        continue;
      foot = [position.x, position.y - scale.y / 2, position.z];
    }
  }
  return { foot, instances, triangles, batches };
}
const colony = { ...generate(2).lands[1], owner: 0, pop: 5 };
const miel = settlement(localSeed(2, colony.id), colony);

test("Le vrai moulin de Miel est ancré au bord dégagé de sa parcelle sans coût ni déplacement du champ", () => {
  const field = miel.sites.find((v) => v.kind === "Champ");
  const fieldBefore = structuredClone(field);
  const ordinary = mill(miel, false);
  const prairie = mill(miel, true);
  const [x, y, z] = prairie.foot;
  assert.ok(x < field.x - 0.8, "tour à gauche des sillons, pas derrière eux");
  assert.ok(
    Math.hypot(x - field.x, z - field.z) + 0.4 < 1.42,
    "moulin dans le rayon déjà dégagé lors de la construction",
  );
  assert.ok(
    Math.abs(y - height(miel.seed, x, z)) < 0.08,
    "pied au contact du terrain",
  );
  assert.deepEqual(field, fieldBefore);
  assert.equal(prairie.instances, ordinary.instances);
  assert.equal(prairie.triangles, ordinary.triangles);
  assert.equal(prairie.batches, ordinary.batches);
});
test("Le dessin de Miel sur la carte ne change pas", () => {
  assert.deepEqual(mill(miel, true, true), mill(miel, false, true));
});
