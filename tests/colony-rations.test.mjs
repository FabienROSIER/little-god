import assert from "node:assert/strict";
import test from "node:test";
import { advance, order, orders, realm } from "../src/realm.ts";
import { load, save } from "../src/save.ts";
import { create } from "../src/sim.ts";

function colony(pop = 12) {
  const capital = create(42);
  capital.level = 5;
  capital.food = 0;
  const r = realm(capital);
  r.next = 99_999;
  const local = r.lands[1];
  local.owner = 0;
  local.loyalty = 95;
  local.route = false;
  local.fort = 0;
  local.pop = pop;
  realm(capital);
  local.town.sites = local.town.sites.filter((site) => site.kind !== "Champ");
  for (const p of local.town.people)
    Object.assign(p, { wait: 10000, hunger: 0 });
  return { capital, r, local };
}

function through(capital, end) {
  while (capital.realm.time < end) advance(capital);
}
function resume(s) {
  let payload;
  globalThis.localStorage = {
    getItem: () => payload,
    setItem: (_, data) => (payload = data),
  };
  assert.ok(save(s));
  const resumed = load();
  assert.ok(resumed?.realm);
  return resumed;
}

test("un vieux drapeau pénurie ne survit pas à une reprise avec 51 vivres pour 11 personnes", () => {
  const { capital, local } = colony(11);
  local.town.food = 51;
  local.crisis = 1;
  local.town.dry = 1;
  const restored = resume(capital).realm.lands[1];
  assert.equal(restored.town.food, 51);
  assert.equal(restored.loyalty, 95);
  assert.equal(restored.crisis, 0);
  assert.equal(restored.town.dry, 0);
  assert.deepEqual(restored.town.people, local.town.people);
});

test("une population locale bien nourrie ne perd pas 18 loyauté si la capitale ne fournit rien", () => {
  const { capital, local } = colony();
  local.route = true;
  local.town.food = 60;
  through(capital, 200);
  assert.equal(capital.food, 0);
  assert.equal(local.crisis, 0);
  assert.ok(local.loyalty >= 95);
});

test("à sec, la colonie souffre ; le champ la stabilise ensuite uniquement avec sa vraie production", () => {
  const { capital, local } = colony();
  const home = local.town;
  home.food = 0;
  through(capital, 200);
  assert.equal(local.crisis, 1);
  assert.equal(local.loyalty, 77);
  assert.equal(home.dry, 0);

  // Encore une ration sous le seuil de sortie, juste avant le prochain cycle du champ.
  home.food = 23;
  home.t = 59;
  home.sites.push({
    x: 4,
    z: 2,
    kind: "Champ",
    stock: -1,
    fire: 0,
    built: 1,
    tier: 1,
  });
  through(capital, 202);
  assert.equal(home.food, 26);
  assert.equal(local.crisis, 0);
  assert.match(capital.realm.history[0], /rétablies/i);
});

test("un convoi insuffisant ne met pas fin à la pénurie ; le second règle le déficit réel", () => {
  const { capital, r, local } = colony();
  const home = local.town;
  home.food = 0;
  capital.food = 60;
  advance(capital);
  assert.equal(local.crisis, 1);

  const firstPrice = capital.food;
  order(capital, 1, "supply");
  assert.equal(capital.food, firstPrice - 16);
  const firstArrives = r.ships.find((f) => f.mission === "resupply").arrival;
  through(capital, Math.ceil(firstArrives / 10) * 10);
  assert.equal(home.food, 16);
  assert.equal(local.crisis, 1);
  assert.ok(orders(capital, 1).some((o) => o.id === "supply" && !o.reason));

  assert.match(order(capital, 1, "supply"), /Ravitailler/);
  const secondArrives = r.ships.find((f) => f.mission === "resupply").arrival;
  through(capital, Math.ceil(secondArrives / 10) * 10);
  assert.ok(home.food >= 32);
  assert.equal(local.crisis, 0);
});

test("deux fortifications et une route achètent de vraies rations automatiques", () => {
  const { capital, r, local } = colony(8);
  local.route = true;
  local.fort = 2;
  local.loyalty = 65;
  local.town.food = 0;
  const gold = r.gold;
  through(capital, 200);
  assert.equal(r.gold, gold + 2 - 12);
  assert.equal(local.town.food, 16);
  assert.equal(local.crisis, 0);
  assert.ok(local.loyalty >= 85);
});

test("une colonie réellement abandonnée peut toujours se soulever", () => {
  const { capital, local, r } = colony();
  local.town.food = 0;
  local.loyalty = 35;
  through(capital, 400);
  assert.notEqual(local.owner, 0);
  assert.equal(local.route, false);
  assert.match(r.history[0], /Révolte \(pénurie\).*Route fermée/);
});
