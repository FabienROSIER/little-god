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
  // Isolate civil unrest from the simultaneous retaliation opened by the attack.
  r.next = 999999;
  r.ships = r.ships.filter((fleet) => fleet.mission !== "raid");
  const colony = r.lands[3].town;
  colony.food = 0;
  colony.sites = colony.sites.filter((site) => site.kind !== "Champ");
  for (const person of colony.people) person.wait = 1000;
  run(s, 800);
  assert.notEqual(r.lands[3].owner, 0);
  assert.ok(r.history.some((entry) => entry.includes("Révolte (pénurie)")));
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
  l.town.food = 0;
  for (const person of l.town.people)
    Object.assign(person, { wait: 1000, hunger: 0 });
  run(s, 170);
  assert.equal(l.crisis, 0);
  assert.ok(l.town.food >= 16);
  assert.equal(r.gold, gold + 2 - 12);
  assert.ok(l.loyalty >= 80);
});
test("Les cinq fondateurs survivent au voyage, récoltent et bâtissent dans une colonie persistante", () => {
  const [s, r] = voyage(),
    names = s.people.slice(-5).map((p) => p.name);
  order(s, 1, "settle");
  run(s, 140);
  const l = r.lands[1],
    town = l.town;
  assert.deepEqual(
    town.people.map((p) => p.name),
    names,
  );
  for (const key of ["build", "build", "build", "build", "route"])
    order(s, 1, key);
  run(s, 5600);
  assert.equal(town.people.length, l.pop);
  assert.ok(town.people.length > 10);
  assert.ok(
    town.sites.filter((b) => b.kind === "Maison" && b.built === 1).length > 2,
  );
  assert.ok(town.wood > 10 && town.stone > 10);
  const restored = JSON.parse(JSON.stringify(s));
  run(restored, 80);
  run(s, 80);
  assert.deepEqual(restored.realm, r);
});
test("La fête et l’atelier sollicitent les ressources de la colonie", () => {
  const [s, r] = voyage();
  order(s, 1, "settle");
  run(s, 130);
  const l = r.lands[1],
    t = l.town;
  t.food = 44;
  l.loyalty = 59;
  order(s, 1, "feast");
  assert.equal(t.food, 32);
  assert.equal(l.loyalty, 74);
  assert.ok(t.people.every((p) => p.bless === 100));
  t.wood = t.stone = 60;
  order(s, 1, "route");
  const baseline = structuredClone(s);
  order(s, 1, "workshop");
  run(s, 220);
  run(baseline, 220);
  assert.equal(r.gold, baseline.realm.gold + 5);
});
test("Une seule intervention, effet de loyauté et fenêtre de l’élan final", () => {
  const [s, r] = voyage();
  order(s, 3, "attack");
  const fleet = r.ships[0];
  fleet.strength = 22;
  const late = structuredClone(s);
  order(s, 3, "grace");
  run(s, fleet.end - 40);
  order(s, 3, "surge");
  assert.equal(s.energy, 80);
  run(s, 60);
  assert.equal(r.lands[3].loyalty, 68);
  order(late, 3, "surge");
  assert.equal(late.energy, 100);
  run(late, fleet.end - 40);
  order(late, 3, "surge");
  assert.equal(late.energy, 60);
  run(late, 60);
  assert.equal(late.realm.lands[3].owner, 0);
  assert.equal(late.realm.lands[3].loyalty, 48);
});
test("Migration des anciennes colonies sans perte de population ni de routes", () => {
  const [s, r] = voyage();
  order(s, 1, "settle");
  run(s, 140);
  order(s, 1, "route");
  for (const l of r.lands) delete l.town;
  let data = "";
  globalThis.localStorage = {
    getItem: () => data,
    setItem: (_, v) => (data = v),
  };
  save(s);
  const restored = load();
  const l = realm(restored).lands[1];
  assert.equal(l.town.people.length, 5);
  assert.equal(l.route, true);
  assert.equal(l.owner, 0);
  assert.equal(restored.people.length, 55);
  l.town.people[0].hunger = null;
  save(restored);
  const repaired = realm(load()).lands[1];
  assert.equal(repaired.route, true);
  assert.equal(repaired.town.people.length, 5);
  assert.ok(Number.isFinite(repaired.town.people[0].hunger));
});
