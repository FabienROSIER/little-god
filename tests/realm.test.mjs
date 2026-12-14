import test from "node:test";
import assert from "node:assert/strict";
import { create, tick } from "../src/sim.ts";
import {
  advance,
  generate,
  realm,
  order,
  validRealm,
  warning,
} from "../src/realm.ts";
import { save, load } from "../src/save.ts";

const city = create(42);
for (let i = 0; i < 32000 && city.people.length < 60; i++) tick(city);
function voyage() {
  const s = structuredClone(city);
  const r = realm(s);
  r.next = 999999;
  return [s, r];
}
function run(s, n) {
  for (let i = 0; i < n; i++) advance(s);
}
test("La cité existante reste intacte avant l’ouverture du port", () => {
  assert.equal(city.people.length, 60);
  run(city, 900);
  assert.equal(city.realm, undefined);
  assert.deepEqual(generate(42), generate(42));
  assert.notDeepEqual(generate(42).lands, generate(43).lands);
});
test("Exploration, migration, route et sauvegarde en mer", () => {
  const [s, r] = voyage();
  order(s, 2, "explore");
  order(s, 1, "settle");
  assert.equal(s.people.length, 55);
  order(s, 1, "settle");
  assert.equal(s.people.length, 55);
  let data = "";
  globalThis.localStorage = {
    getItem: () => data,
    setItem: (_, v) => (data = v),
  };
  save(s);
  const restored = load();
  assert.deepEqual(restored.realm, r);
  run(restored, 120);
  run(s, 120);
  assert.equal(r.lands[2].known, true);
  assert.equal(r.lands[1].owner, 0);
  assert.equal(r.rank, 6);
  assert.deepEqual(restored.realm, r);
  order(s, 1, "route");
  run(s, 220);
  assert.ok(r.earned > 0);
  r.ships.push({ to: 15 });
  assert.equal(validRealm(r), false);
  save(s);
  assert.equal(load().realm, undefined);
  assert.equal(load().people.length, 55);
});
test("Une vraie invasion rivale est évitable avec le bouclier", () => {
  const [s, r] = voyage();
  order(s, 1, "settle");
  run(s, 120);
  r.next = 130;
  for (let i = 0; i < 5000 && warning(r)?.to !== 1; i++) advance(s);
  assert.equal(warning(r)?.to, 1);
  const guarded = structuredClone(s);
  order(guarded, 1, "shield");
  const food = guarded.food;
  order(guarded, 1, "defend");
  assert.equal(guarded.food, food);
  run(guarded, 400);
  run(s, 400);
  assert.equal(guarded.realm.lands[1].owner, 0);
  assert.notEqual(r.lands[1].owner, 0);
});
test("Conquête puis révolte si la colonie est abandonnée", () => {
  const [s, r] = voyage();
  order(s, 3, "attack");
  run(s, 300);
  assert.equal(r.lands[3].owner, 0);
  s.food = 0;
  run(s, 800);
  assert.notEqual(r.lands[3].owner, 0);
});
test("Une coalition peut gagner sans offensive et déclencher le commerce", () => {
  const [s, r] = voyage();
  r.gold = 300;
  s.food = 400;
  for (const l of r.lands.filter((l) => l.owner > 0)) {
    l.known = true;
    order(s, l.id, "aid");
    order(s, l.id, "aid");
    order(s, l.id, "pact");
    order(s, l.id, "route");
  }
  assert.equal(r.rank, 10);
  assert.ok(r.victories.includes("Diplomatie"));
  run(s, 5000);
  assert.ok(r.victories.includes("Commerce"));
  order(s, 0, "creation");
  assert.equal(r.lands.length, 10);
  assert.ok(validRealm(r));
});
test("Rappeler la flotte rembourse une partie des vivres et ne change pas la souveraineté", () => {
  const [s, r] = voyage(),
    food = s.food;
  order(s, 3, "attack");
  order(s, 3, "recall");
  assert.equal(r.ships.length, 0);
  order(s, 3, "recall");
  run(s, 300);
  assert.equal(r.lands[3].owner, 1);
  assert.equal(s.food, food - 13);
  assert.equal(r.ships.filter((f) => f.god === 0).length, 0);
});
test("La conquête renforce les rivaux et une alliance réduit la pression", () => {
  const [s, r] = voyage(),
    k = r.lands[5];
  const fort = k.fort;
  order(s, 3, "attack");
  run(s, 300);
  assert.equal(k.fort, fort + 1);
  assert.equal(r.pressure, 1);
  order(s, 5, "aid");
  order(s, 5, "aid");
  order(s, 5, "pact");
  assert.equal(r.pressure, 0);
});
test("Le bouclier a une recharge commune et les routes fortifiées secourent les colonies", () => {
  const [s, r] = voyage();
  order(s, 1, "settle");
  run(s, 120);
  order(s, 1, "shield");
  run(s, 110);
  order(s, 0, "shield");
  assert.equal(r.lands[0].shield, 0);
  order(s, 1, "route");
  order(s, 1, "build");
  order(s, 1, "build");
  const l = r.lands[1],
    gold = r.gold;
  l.crisis = 1;
  l.loyalty = 60;
  run(s, 170);
  assert.equal(l.crisis, 0);
  assert.equal(r.gold, gold + 2 - 12);
  assert.ok(l.loyalty >= 80);
});
