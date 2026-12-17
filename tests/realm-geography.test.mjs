import test from "node:test";
import assert from "node:assert/strict";
import { advance, generate, order, realm } from "../src/realm.ts";
import { create, tick } from "../src/sim.ts";
import { load, save } from "../src/save.ts";

function mapQuality(lands) {
  const spokes = lands
    .slice(1)
    .map((land) => Math.atan2(land.z, land.x))
    .sort((a, b) => a - b);
  const gaps = spokes.map((angle, i) =>
    i === 0 ? angle + 2 * Math.PI - spokes.at(-1) : angle - spokes[i - 1],
  );
  return Math.max(...gaps) - Math.min(...gaps);
}

test("Nouvel archipel : chenaux irréguliers, îles dégagées et premiers voyages courts", () => {
  for (const seed of Array.from({ length: 100 }, (_, i) => i + 1)) {
    const { lands } = generate(seed);
    assert.deepEqual(lands, generate(seed).lands);
    assert.ok(
      mapQuality(lands) >= 0.35,
      `seed ${seed} : une mer ouverte et des groupes distincts, pas huit directions équidistantes`,
    );
    for (const [i, land] of lands.entries()) {
      assert.ok(
        Math.max(Math.abs(land.x), Math.abs(land.z)) < 14.5,
        `seed ${seed}, île ${i} dans le cadre`,
      );
      for (const neighbor of lands.slice(0, i)) {
        assert.ok(
          Math.hypot(land.x - neighbor.x, land.z - neighbor.z) >= 8.44,
          `seed ${seed}, véritable chenal ${neighbor.id}→${i}`,
        );
      }
    }
    for (const i of [1, 2])
      assert.ok(
        Math.hypot(lands[i].x, lands[i].z) <= 14,
        `seed ${seed} : les deux premières expéditions restent courtes`,
      );
  }
});

test("Deux campagnes ne retombent pas sur le même tracé par défaut", () => {
  const layouts = Array.from({ length: 100 }, (_, i) =>
    JSON.stringify(generate(i + 1).lands.map(({ x, z }) => [x, z])),
  );
  assert.ok(
    new Set(layouts).size >= 95,
    "au moins 95 cartes distinctes sur 100 graines",
  );
});

test("Les îles révélées, les biomes et les anciennes cartes continuent d'exister", () => {
  const town = create(42);
  for (let i = 0; i < 32000 && town.people.length < 60; i++) tick(town);
  const map = realm(town);
  assert.deepEqual(
    map.lands.filter((l) => l.known).map((l) => l.id),
    [0, 1, 3, 5],
  );
  assert.equal(map.lands[3].name, "Opale");
  map.lands[1].x = -10;
  map.lands[1].z = 0;
  let data = "";
  globalThis.localStorage = {
    getItem: () => data,
    setItem: (_, v) => {
      data = v;
    },
  };
  save(town);
  const old = load();
  assert.ok(old.realm);
  assert.equal(realm(old).lands[1].x, -10);
  assert.equal(realm(old).lands[1].z, 0);
  order(old, 1, "settle");
  for (let i = 0; i < 120; i++) advance(old);
  assert.equal(realm(old).lands[1].owner, 0);
});
