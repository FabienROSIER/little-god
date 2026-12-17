import assert from "node:assert/strict";
import test from "node:test";
import * as sim from "../src/sim.ts";

test("une ancienne sauvegarde n’a pas d’ordre et peut en recevoir un", () => {
  const island = JSON.parse(JSON.stringify(sim.create(42)));
  assert.equal(typeof sim.activeHarvestPriority, "function");
  assert.equal(sim.activeHarvestPriority(island), undefined);
  const saved = JSON.stringify(island);
  assert.equal(sim.prioritizeHarvest(island, "stone"), true);
  assert.deepEqual(sim.activeHarvestPriority(island), {
    material: "stone",
    until: 450,
  });
  assert.equal(JSON.stringify(island), saved);
  assert.equal(sim.activeHarvestPriority(JSON.parse(saved)), undefined);
});

test("l’ordre ne se prolonge pas en le répétant ; il expire après 45 s", () => {
  const island = sim.create(42);
  island.t = 10;
  assert.equal(sim.prioritizeHarvest(island, "wood"), true);
  island.t = 459;
  assert.equal(sim.prioritizeHarvest(island, "wood"), false);
  assert.deepEqual(sim.activeHarvestPriority(island), {
    material: "wood",
    until: 460,
  });
  island.t = 460;
  assert.equal(sim.activeHarvestPriority(island), undefined);
  assert.equal(sim.prioritizeHarvest(island, null), false);
});

test("un seul ordre : bascule, refus d’un stock suffisant et annulation", () => {
  const island = sim.create(42);
  assert.equal(sim.prioritizeHarvest(island, "wood"), true);
  island.t = 80;
  assert.equal(sim.prioritizeHarvest(island, "stone"), true);
  assert.deepEqual(sim.activeHarvestPriority(island), {
    material: "stone",
    until: 530,
  });
  island.wood = 9;
  assert.equal(sim.prioritizeHarvest(island, "wood"), false);
  assert.equal(sim.activeHarvestPriority(island)?.material, "stone");
  assert.equal(sim.prioritizeHarvest(island, null), true);
  assert.equal(sim.activeHarvestPriority(island), undefined);
});

const site = (kind, x, z, built = 1) => ({
  kind,
  x,
  z,
  built,
  stock: 10,
  tier: 1,
  fire: 0,
});

function village(wood, stone, food = 32) {
  const island = sim.create(42);
  Object.assign(island, {
    wood,
    stone,
    food,
    sites: [
      site("Arbre", 2, 0),
      site("Roche", 0, 2),
      site("Verger", -2, 0),
      site("Maison", 0, -2),
    ],
  });
  const worker = island.people[0];
  Object.assign(worker, { x: 0, z: 0, fatigue: 0, hunger: 0 });
  return { island, worker };
}

for (const [material, wood, stone, ordinary, ordered] of [
  ["stone", 2, 2, "Coupe du bois", "Extrait la pierre"],
  ["wood", 8, 0, "Extrait la pierre", "Coupe du bois"],
]) {
  test(`un ordre (${material}) change uniquement la destination du prochain trajet`, () => {
    const control = village(wood, stone);
    sim.work(control.island, control.worker, []);
    assert.equal(control.worker.job, ordinary);

    const { island, worker } = village(wood, stone);
    assert.equal(sim.prioritizeHarvest(island, material), true);
    sim.work(island, worker, []);
    assert.equal(worker.job, ordered);
    assert.equal(island.wood, wood);
    assert.equal(island.stone, stone);
    assert.equal(worker.carry, undefined);
  });
}

test("les nouvelles affectations maintiennent les priorités de vivres, repos et chantier", () => {
  const hungry = village(2, 2, 31); // Just below four rations per inhabitant.
  sim.prioritizeHarvest(hungry.island, "stone");
  sim.work(hungry.island, hungry.worker, []);
  assert.equal(hungry.worker.job, "Cueille");

  const tired = village(2, 2);
  tired.worker.fatigue = 90;
  sim.prioritizeHarvest(tired.island, "stone");
  sim.work(tired.island, tired.worker, []);
  assert.equal(tired.worker.job, "Se repose");

  const building = village(2, 2);
  building.island.sites[3].built = 0.4;
  sim.prioritizeHarvest(building.island, "stone");
  sim.work(building.island, building.worker, []);
  assert.equal(building.worker.job, "Construit");
});

test("l’ordre ne détourne pas un trajet commencé et ne change pas le rendement", () => {
  const { island, worker } = village(2, 2);
  worker.target = 0; // Already on the way to a tree.
  sim.prioritizeHarvest(island, "stone");
  sim.work(island, worker, []);
  assert.equal(worker.job, "Coupe du bois");
  assert.equal(worker.target, 0);

  // Lio has reached his drop-off point.
  Object.assign(worker, { x: -0.52, z: 2.65, target: -1, carry: "Arbre" });
  sim.work(island, worker, []);
  assert.equal(island.wood, 4);
  assert.equal(island.stone, 2);
  assert.equal(worker.carry, undefined);
  assert.equal(sim.activeHarvestPriority(island)?.material, "stone");
});

test("un gisement indisponible ne bloque pas la récolte normale", () => {
  const { island, worker } = village(2, 2);
  island.sites[1].stock = 0;
  sim.prioritizeHarvest(island, "stone");
  sim.work(island, worker, []);
  assert.equal(worker.job, "Coupe du bois");
  assert.equal(sim.activeHarvestPriority(island)?.material, "stone");
});

test("une livraison à 4 pierres termine l’ordre même si le chantier les dépense aussitôt", () => {
  const island = sim.create(42);
  island.t = 209;
  island.wood = 12;
  island.stone = 2;
  for (const person of island.people) person.wait = 1;
  Object.assign(island.people[0], {
    x: -0.52,
    z: 2.65,
    carry: "Roche",
    hunger: 0,
    wait: 0,
  });
  assert.equal(sim.prioritizeHarvest(island, "stone"), true);

  sim.tick(island);

  assert.ok(island.sites.some((b) => b.kind === "Maison" && b.built < 1));
  assert.equal(island.stone, 0);
  assert.equal(island.wood, 3);
  assert.equal(sim.activeHarvestPriority(island), undefined);
  assert.equal(
    island.log.filter(
      (line) => line === "Récolte prioritaire terminée · Pierre livrée",
    ).length,
    1,
  );
  sim.tick(island);
  assert.equal(
    island.log.filter(
      (line) => line === "Récolte prioritaire terminée · Pierre livrée",
    ).length,
    1,
  );
});
