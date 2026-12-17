import { test } from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { create, tick } from "../src/sim.ts";
import { decorate } from "../src/models.ts";

test("L’aire pavée épouse les livraisons réelles de plusieurs villages", () => {
  for (const seed of [13, 42, 99, 113, 7089]) {
    const town = create(seed),
      scene = new T.Group(),
      matrix = new T.Matrix4();
    decorate(scene, town);
    const stones = [];
    for (const batch of scene.children) {
      if (batch.geometry.type !== "DodecahedronGeometry") continue;
      for (let i = 0; i < batch.count; i++) {
        batch.getMatrixAt(i, matrix);
        const [, dy] = new T.Vector3().setFromMatrixScale(matrix);
        const [, , , , , , , , , , , , x, , z] = matrix.elements;
        if (dy < 0.09 && Math.abs(x) < 1.55 && z > 1.15 && z < 3.2)
          stones.push({ x, z });
      }
    }

    let deliveries = 0;
    for (let i = 0; i < 1800; i++) {
      const carrying = new Set(town.people.filter((p) => p.carry));
      tick(town);
      for (const person of town.people) {
        if (
          !carrying.has(person) ||
          person.carry ||
          person.job !== "Rapporte la récolte" ||
          person.wait !== 10
        )
          continue;
        deliveries++;
        assert.ok(
          stones.some(
            (stone) =>
              Math.hypot(stone.x - person.x, stone.z - person.z) < 0.43,
          ),
          `sur l’île ${seed}, la zone de dépôt est juste sous ${person.name}`,
        );
      }
    }
    assert.ok(
      deliveries >= 20,
      `l’île ${seed} produit un échantillon de livraisons`,
    );
  }
});
