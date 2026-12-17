import { test } from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { create } from "../src/sim.ts";
import { models } from "../src/models.ts";

function orchard(stock, { snow = false, kind = "Verger", mini = true } = {}) {
  const town = create(42);
  town.sites = [{ x: 0, z: 0, kind, stock, fire: 0, built: 1, tier: 0 }];
  town.people = [];
  const group = new T.Group();
  models(group)(town, 0, false, 0, snow, mini);
  const bounds = new T.Box3(),
    matrix = new T.Matrix4(),
    colors = [],
    c = new T.Color();
  // Only inspect instances around the orchard, not the distant ambient birds.
  for (const mesh of group.children) {
    mesh.geometry.computeBoundingBox();
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      if (Math.hypot(matrix.elements[12], matrix.elements[14]) > 1.8) continue;
      bounds.union(mesh.geometry.boundingBox.clone().applyMatrix4(matrix));
      mesh.getColorAt(i, c);
      colors.push(c.getHex());
    }
  }
  return { size: bounds.getSize(new T.Vector3()), colors };
}

test("La silhouette du fruitier se distingue du pin, même en miniature enneigée", () => {
  for (const snow of [true, false]) {
    const fruit = orchard(12, { snow }).size,
      pine = orchard(12, { snow, kind: "Arbre" }).size;
    assert.ok(
      fruit.x > 1.3 * fruit.y,
      "la couronne du fruitier est basse et large",
    );
    assert.ok(pine.y > pine.x, "le pin voisin garde une silhouette verticale");
  }
});

test("La cueillette retire les fruits, pas l’arbre ; un site supprimé ne laisse rien", () => {
  for (const mini of [true, false]) {
    const ready = orchard(9, { mini }),
      empty = orchard(0.9, { mini }),
      removed = orchard(-999, { mini });
    assert.ok(
      empty.size.x >= ready.size.x * 0.85 &&
        empty.size.y >= ready.size.y * 0.85,
      "un verger épuisé conserve sa silhouette",
    );
    assert.ok(
      ready.colors.length > empty.colors.length,
      "des fruits marquent le stock disponible",
    );
    assert.equal(removed.colors.length, 0);
    if (mini)
      assert.ok(
        ready.colors.length <= 3,
        "trois instances maximum dans l’archipel",
      );
  }
});
