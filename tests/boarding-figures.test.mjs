import { test } from "node:test";
import assert from "node:assert/strict";
import { boardingFigure } from "../src/boarding-figures.ts";

const draw = (approaches) => {
  const shape = [];
  boardingFigure(
    (...args) => shape.push(args),
    0,
    0,
    0,
    0x52e6f4,
    0,
    approaches,
  );
  return shape;
};

test("À couleur identique, la silhouette d’un abordeur se lit sans code couleur", () => {
  const front = draw(true),
    village = draw(false);
  assert.notDeepEqual(
    front.map(([shape, , ...pose]) => [shape, pose]),
    village.map(([shape, , ...pose]) => [shape, pose]),
  );
  const [shield] = front.filter(([shape]) => shape === "box");
  assert.ok(
    shield[6] > 0.2 && shield[3] < 0.2,
    "le bouclier se détache à hauteur du torse",
  );
  assert.ok(
    front.some(([shape, , , y]) => shape === "stone" && y > 0.3),
    "un casque facetté",
  );
});

test("Le rôle emploie les six pièces existantes et aucune géométrie nouvelle", () => {
  const front = draw(true),
    village = draw(false);
  const known = new Set(["pole", "ball", "stone", "box"]);
  assert.equal(front.length, village.length);
  assert.ok(front.every(([shape]) => known.has(shape)));
  const budget = { pole: 28, ball: 80, stone: 36, box: 12 };
  const triangles = (parts) =>
    parts.reduce((total, [shape]) => total + budget[shape], 0);
  assert.ok(triangles(front) <= triangles(village));
});
