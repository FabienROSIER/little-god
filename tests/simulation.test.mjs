import test from "node:test";
import assert from "node:assert/strict";
import { create, tick, cast, effect, populate } from "../src/sim.ts";
const q = { x: 0, z: 1 };
test("Seed stable et reprise déterministe", () => {
  const s = create(35);
  assert.deepEqual(s, create(35));
  assert.notDeepEqual(s.sites, create(36).sites);
  for (let i = 0; i < 890; i++) tick(s);
  const copy = JSON.parse(JSON.stringify(s));
  for (let i = 0; i < 500; i++) {
    tick(s);
    tick(copy);
  }
  assert.deepEqual(s, copy);
});
test("Autonomie sur quatre jours, ressources et croissance", () => {
  for (const seed of [1, 42, 678, 55555]) {
    const s = create(seed);
    for (let i = 0; i < 14400; i++) {
      tick(s);
      assert.ok(
        Math.min(s.wood, s.stone, s.food) >= 0 && s.people.length <= 60,
      );
    }
    assert.ok(
      s.level >= 4 && s.people.length > 20,
      JSON.stringify([seed, s.level, s.people.length]),
    );
    assert.ok(s.sites.some((b) => b.kind === "Sanctuaire"));
    const homes = s.sites.filter((b) => b.kind === "Maison");
    assert.equal(homes.length, 6);
    assert.ok(homes.every((h) => Math.abs(h.x) > 1.65));
    assert.ok(s.people.length > homes.length * 4);
  }
});
test("Coûts, ciblage, progression et interactions", () => {
  const s = create(42),
    home = s.sites[0];
  assert.equal(cast(s, 5, q), false);
  assert.equal(cast(s, 0, { x: 20, z: 0 }), false);
  assert.equal(s.energy, 100);
  s.glory = 100;
  assert.ok(cast(s, 4, home));
  assert.ok(home.fire);
  assert.ok(cast(s, 0, home));
  assert.equal(home.fire, 0);
  assert.equal(s.energy, 58);
  assert.equal(cast(s, 5, q), false);
  const n = s.sites.length;
  effect(s, 1, q);
  assert.ok(s.sites.length > n);
  effect(s, 2, q);
  assert.equal(s.food, 50);
  effect(s, 3, q);
  assert.ok(s.people[0].bless);
  effect(s, 5, home);
  assert.ok(home.built < 0.1);
  home.fire = 10;
  effect(s, 6, home);
  assert.equal(home.fire, 0);
  s.people = [];
  populate(s, 8);
  assert.equal(s.people.length, 8);
});
test("Répondre à un besoin réel donne de la ferveur, sans gaspiller une bénédiction", () => {
  const s = create(42);
  assert.ok(cast(s, 1, q));
  assert.equal(s.favors, 1);
  assert.equal(s.glory, 8);
  s.glory = 50;
  const before = s.energy;
  assert.equal(cast(s, 3, { x: -5, z: -3 }), false);
  assert.equal(s.energy, before);
  s.t = 300;
  s.dry = 420;
  assert.ok(cast(s, 0, q));
  assert.equal(s.dry, 0);
  assert.equal(s.favors, 2);
});
test("La pluie préserve les réserves, les ruines persistent après sauvegarde", () => {
  const s = create(42);
  effect(s, 4, s.sites[0]);
  const safe = structuredClone(s);
  cast(safe, 0, safe.sites[0]);
  for (let i = 0; i < 130; i++) {
    tick(safe);
    tick(s);
  }
  assert.ok(safe.food > s.food);
  assert.ok(s.sites[0].ruinsUntil > s.t);
  assert.equal(safe.sites[0].ruinsUntil, undefined);
  effect(s, 5, s.sites[0]);
  const loaded = JSON.parse(JSON.stringify(s));
  for (let i = 0; i < 280; i++) tick(loaded);
  assert.equal(loaded.sites[0].built, 0.02);
  for (let i = 0; i < 570; i++) tick(loaded);
  assert.equal(loaded.sites[0].built, 1);
});
