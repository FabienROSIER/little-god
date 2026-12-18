import test from "node:test";
import assert from "node:assert/strict";
import { generate, order } from "../src/realm.ts";
import { load, save } from "../src/save.ts";
import { historicalChart, prepareSylve } from "./fixtures/sylve.mjs";

const coords = (r) => r.lands.map(({ x, z }) => [x, z]);

function resume(s) {
  let payload = JSON.stringify(s);
  globalThis.localStorage = {
    getItem: () => payload,
    setItem: (_, data) => (payload = data),
  };
  return load();
}

test("Anciens archipels : nouvelle carte sans refaire les îles, équipages ou échéances", () => {
  const town = prepareSylve(true);
  assert.match(order(town, 5, "attack"), /Offensive/);
  assert.match(order(town, 5, "reinforce-1"), /Renfort/);
  assert.deepEqual(coords(town.realm), historicalChart);

  const expected = structuredClone(town);
  const target = generate(town.seed).lands;
  expected.realm.lands.forEach((land, i) => {
    land.x = target[i].x;
    land.z = target[i].z;
  });
  const result = resume(town);
  assert.deepEqual(coords(result.realm), coords(expected.realm));
  // JSON removes undefined fields just like the normal localStorage round trip.
  assert.deepEqual(result, JSON.parse(JSON.stringify(expected)));
  assert.ok(save(result));
  assert.deepEqual(load(), result);
});

test("Cartes récentes et tracés non historiques ne sont pas remplacés", () => {
  const town = prepareSylve();
  const recent = coords(town.realm);
  assert.deepEqual(coords(resume(town).realm), recent);
  town.realm.lands[1].x = -10;
  town.realm.lands[1].z = 0;
  assert.deepEqual(coords(resume(town).realm), coords(town.realm));
});

test("Astrée trouve une place en mer dans une partie neuve ou reprise", () => {
  const clearance = (r) => {
    const land = r.lands[9];
    return Math.min(
      ...r.lands
        .slice(0, 9)
        .map((other) => Math.hypot(land.x - other.x, land.z - other.z)),
    );
  };
  for (const seed of [1, 42, 678]) {
    const town = prepareSylve(false);
    town.seed = seed;
    town.realm = generate(seed);
    town.realm.rank = 9;
    town.energy = 100;
    town.glory = 700;
    assert.match(order(town, 0, "creation"), /Faire émerger Astrée/);
    const astree = town.realm.lands[9];
    assert.equal(astree.name, "Astrée");
    assert.ok(clearance(town.realm) >= 7.4, `seed ${seed}`);
    const created = [astree.x, astree.z];
    [astree.x, astree.z] = [5, 5]; // Historical constant Astrée.
    astree.owner = 0;
    astree.pop = 17;
    const migrated = resume(town).realm;
    assert.deepEqual([migrated.lands[9].x, migrated.lands[9].z], created);
    assert.deepEqual(
      migrated.lands[9],
      JSON.parse(JSON.stringify({ ...astree, x: created[0], z: created[1] })),
    );
  }
});
