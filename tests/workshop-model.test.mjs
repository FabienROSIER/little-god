import { test } from "node:test";
import assert from "node:assert/strict";
import { create } from "../src/sim.ts";
import { generate } from "../src/realm.ts";
import { drawWorkshop } from "../src/workshop-model.ts";

const town = create(7926);
const land = generate(13).lands.find((l) => l.kind === 6);
const paint = (overrides = {}, detail = false) => {
  const traces = [];
  drawWorkshop(
    (...args) => traces.push(args),
    town.seed,
    { ...land, owner: 0, route: true, workshop: true, town, ...overrides },
    detail,
  );
  return traces;
};

test("L’atelier ne figure que sur une colonie qui l’a réellement activé", () => {
  assert.equal(paint({ workshop: false }).length, 0);
  assert.equal(paint({ route: false }).length, 0);
  assert.equal(paint({ owner: -1 }).length, 0);
  assert.equal(paint({ owner: 3 }).length, 0);
  const marker = paint();
  assert.ok(marker.length > 3 && marker.length <= 8);
  assert.ok(marker.every(([shape]) => ["box", "pole"].includes(shape)));
});

test("Le foyer indique les vraies réserves de production, sans ajouter de géométrie", () => {
  const waiting = paint({ town: { ...town, wood: 8, stone: 3 } }, true);
  const ready = paint({ town: { ...town, wood: 8, stone: 4 } }, true);
  assert.deepEqual(
    waiting.map(([mesh, , ...pose]) => [mesh, pose]),
    ready.map(([mesh, , ...pose]) => [mesh, pose]),
  );
  assert.equal(ready.filter((call, i) => call[1] !== waiting[i][1]).length, 1);
});
