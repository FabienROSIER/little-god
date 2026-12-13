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
