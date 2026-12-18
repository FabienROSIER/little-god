import test from "node:test";
import assert from "node:assert/strict";
import { redeemDawn } from "../src/dawn.ts";
import { create } from "../src/sim.ts";

function threatened() {
  const town = create(42);
  Object.assign(town, { dry: 800, food: 12, energy: 17 });
  town.sites.find((site) => site.kind === "Maison").fire = 50;
  for (const p of town.people) p.hunger = 30;
  return town;
}

test("Aube : mémorise le débit et les soins, puis conserve les objets vivants", () => {
  const town = threatened();
  const person = town.people[0];
  const house = town.sites.find((site) => site.kind === "Maison");
  const profile = { dawns: 1, winter: 2842 };
  const writes = [];
  assert.equal(
    redeemDawn(
      town,
      profile,
      (p) => {
        writes.push(structuredClone(p));
        return true;
      },
      (next) => {
        assert.equal(town.dry, 800);
        assert.equal(profile.dawns, 1);
        writes.push(structuredClone(next));
        return true;
      },
    ),
    undefined,
  );
  assert.deepEqual(writes, [{ dawns: 0, winter: 2842 }, town]);
  assert.equal(town.people[0], person);
  assert.equal(person.hunger, 0);
  assert.equal(person.bless, 350);
  assert.equal(house.fire, 0);
  assert.equal(town.food, 52);
  assert.equal(town.dry, 0);
  assert.equal(town.energy, 100);
  assert.deepEqual(profile, { dawns: 0, winter: 2842 });
  assert.equal(
    redeemDawn(
      town,
      profile,
      () => assert.fail(),
      () => assert.fail(),
    ),
    "empty",
  );
  assert.equal(town.food, 52);
});

test("Aube : remboursement immédiat d'un refus campagne, aucune mutation vivante", () => {
  const town = threatened();
  const original = structuredClone(town);
  const profile = { dawns: 1, winter: 2842 };
  let disk = structuredClone(profile);
  const order = [];
  const result = redeemDawn(
    town,
    profile,
    (p) => {
      disk = structuredClone(p);
      order.push(disk.dawns);
      return true;
    },
    (next) => {
      assert.equal(next.dry, 0);
      order.push("rejet campagne");
      return false;
    },
  );
  assert.equal(result, "campaign");
  assert.deepEqual(order, [0, "rejet campagne", 1]);
  assert.deepEqual(disk, profile);
  assert.equal(profile.dawns, 1);
  assert.deepEqual(town, original);
});

test("Aube : refus profil initial sans écriture campagne", () => {
  const town = threatened();
  const original = structuredClone(town);
  const profile = { dawns: 1, winter: 2842 };
  assert.equal(
    redeemDawn(
      town,
      profile,
      () => false,
      () => assert.fail(),
    ),
    "profile",
  );
  assert.equal(profile.dawns, 1);
  assert.deepEqual(town, original);
});

test("Aube : le double refus ne prétend pas avoir remboursé sur disque", () => {
  const town = threatened();
  const original = structuredClone(town);
  const profile = { dawns: 1, winter: 2842 };
  let writes = 0;
  assert.equal(
    redeemDawn(
      town,
      profile,
      () => ++writes === 1,
      () => false,
    ),
    "refund",
  );
  assert.equal(profile.dawns, 1);
  assert.deepEqual(town, original);
});
