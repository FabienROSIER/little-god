import { test } from "node:test";
import assert from "node:assert/strict";
import * as boarding from "../src/boarding-figures.ts";
const { boardingFigure } = boarding;

const draw = (approaches, guard) => {
  const shape = [];
  boardingFigure(
    (...args) => shape.push(args),
    0,
    0,
    0,
    0x52e6f4,
    0,
    approaches,
    guard,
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

test("Au-dessus du corps, une coiffe de défenseur dépasse le casque adverse sans recolorer le camp", () => {
  const attacker = draw(true);
  const defender = draw(false);
  const helm = attacker.find(([shape, , , y]) => y > 0.32 && shape === "stone");
  const brim = defender.find(
    ([, c, , y, , , depth]) => c === 0x52e6f4 && y > 0.3 && depth <= 0.07,
  );
  assert.ok(brim[5] >= helm[5] + 0.025, "le bord visible excède le casque");
  const budget = { pole: 28, ball: 80, stone: 36, box: 12 };
  const total = defender.reduce((sum, [shape]) => sum + budget[shape], 0);
  assert.ok(total <= 256, "pas plus de triangles que la figurine actuelle");
});


test("La garde ne commence que pour le vrai débarquement et se propage dans le rang", () => {
  assert.equal(typeof boarding.boardingGuard, "function");
  const guard = boarding.boardingGuard;
  assert.equal(guard(-1, 0, false), 0);
  assert.ok(guard(0, 0, false) < -.6, "au débarquement le bouclier part bas");
  assert.ok(guard(12, 0, false) - guard(12, 5, false) > .8, "le geste se propage nettement le long du rang");
  assert.equal(guard(22, 0, false), 1);
  assert.equal(guard(22, 5, false), 1);
  assert.ok(guard(67, 0, false) < guard(22, 0, false));
});

test("L’intention ne déplace que le même bouclier ; le défenseur et le mouvement réduit restent stables", () => {
  const idle = draw(true, 0);
  const raised = draw(true, 1);
  assert.deepEqual(raised.slice(0, -1), idle.slice(0, -1));
  const [upright] = raised.slice(-1);
  const [oldShield] = idle.slice(-1);
  assert.deepEqual(upright.slice(0, 3), oldShield.slice(0, 3));
  assert.deepEqual(upright.slice(5, 8), oldShield.slice(5, 8));
  assert.ok(upright[3] > oldShield[3] + .075, "le même poids passe de la taille à l’épaule");
  assert.ok(upright[10] < -.38, "inclinaison observable, pas un aller-retour du corps");
  assert.deepEqual(draw(false, 1), draw(false, 0));
  for (const tick of [0, 5, 12, 44, 80])
    assert.deepEqual(draw(true, boarding.boardingGuard(tick, 5, true)), raised);
});
