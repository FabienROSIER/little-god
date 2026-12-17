import test from "node:test";
import assert from "node:assert/strict";
import * as sim from "../src/sim.ts";

const center = { x: 0, z: 0 };
const site = (kind, x, z, fire = 0, stock = 10) => ({
  kind,
  x,
  z,
  fire,
  stock,
  built: 1,
  tier: 1,
});

function village(...sites) {
  const s = sim.create(42);
  s.glory = 50;
  s.t = 100;
  s.sites = sites;
  return s;
}

function forecast(s, point) {
  assert.equal(
    typeof sim.windPlan,
    "function",
    "La prévision du Vent est disponible",
  );
  return sim.windPlan(s, point);
}

test("La prévision du Vent ne change rien ; le lancer seul déplace le feu", () => {
  const home = site("Maison", 0, 0, 70);
  const tree = site("Arbre", 1.75, 0);
  const s = village(home, tree);
  const before = structuredClone(s);
  assert.deepEqual(forecast(s, center), { cleared: [home], spread: [tree] });
  assert.deepEqual(s, before);

  assert.equal(sim.cast(s, 6, center), true);
  assert.equal(home.fire, 0);
  assert.equal(tree.fire, 95);
  assert.equal(s.energy, 80);
  assert.equal(s.surge, 330);
});

test("Souffler à distance ne déplace pas le foyer mais accélère les transports", () => {
  const home = site("Maison", 0, 0, 70);
  const tree = site("Arbre", 1.75, 0);
  const s = village(home, tree);
  const far = { x: -3, z: 2 };
  assert.deepEqual(forecast(s, far), { cleared: [], spread: [] });

  assert.equal(sim.cast(s, 6, far), true);
  assert.equal(home.fire, 70);
  assert.equal(tree.fire, 0);
  assert.equal(s.energy, 80);
  assert.equal(s.surge, 330);
});

test("Deux foyers poussés vers le même arbre n’enflamment pas un deuxième arbre", () => {
  const firstFire = site("Maison", 0, 0, 70);
  const secondFire = site("Maison", -0.25, 1, 60);
  const rock = site("Roche", 1, 0);
  const removedTree = site("Arbre", 0.95, 0, 0, -1);
  const westTree = site("Arbre", -1.05, 0);
  const firstTree = site("Arbre", 1.75, 0);
  const secondTree = site("Arbre", 1.2, -0.3);
  const s = village(
    firstFire,
    secondFire,
    rock,
    removedTree,
    westTree,
    firstTree,
    secondTree,
  );
  assert.deepEqual(forecast(s, center), {
    cleared: [firstFire, secondFire],
    spread: [firstTree],
  });

  assert.equal(sim.cast(s, 6, center), true);
  assert.deepEqual(
    s.sites.map((s) => s.fire),
    [0, 0, 0, 0, 0, 95, 0],
  );
});

test("Le Vent peut raviver un foyer sous le vent hors de la zone visée", () => {
  const source = site("Maison", 3.15, 0, 70);
  const destination = site("Arbre", 3.7, 0, 40);
  const s = village(source, destination);
  assert.deepEqual(forecast(s, center), {
    cleared: [source],
    spread: [destination],
  });

  assert.equal(sim.cast(s, 6, center), true);
  assert.equal(source.fire, 0);
  assert.equal(destination.fire, 95);
});
