import assert from "node:assert/strict";
import test from "node:test";
import { load, save } from "../src/save.ts";
import { cast, chooseVillagePlan, create, request, tick } from "../src/sim.ts";
const center = { x: 0, z: 0 };

function playTwoMinutes(seed, plan) {
  const town = create(seed);
  const observed = { shortage: 0 };
  while (town.t < 1200) {
    if (town.t === 50) assert.ok(cast(town, 1, center));
    if (town.t === 180 && plan === "harbor") chooseVillagePlan(town, plan);
    const wish = request(town);
    if (wish?.i === 0) cast(town, 0, wish.target ?? center);
    tick(town);
    if (town.favors) observed.delivery ??= town.answeredAt / 10;
    if (town.level >= 3) observed.port ??= town.t / 10;
    if (town.sites.some((site) => site.kind === "Champ" && site.built === 1))
      observed.field ??= town.t / 10;
    if (town.t > 300 && town.food < town.people.length * 2) observed.shortage++;
  }
  return observed;
}

function hamlet() {
  const town = create(42);
  town.t = 9;
  town.event = 10_000;
  town.level = 2;
  town.wood = 9;
  town.stone = 4;
  for (const person of town.people) person.wait = 100;
  town.sites.push({
    x: -4.9,
    z: -1.3,
    kind: "Maison",
    stock: 10,
    fire: 0,
    built: 1,
    tier: 1,
  });
  return town;
}

test("un village en sauvegarde v1 sans plan garde le champ avant le port", () => {
  const old = JSON.parse(JSON.stringify(hamlet()));
  tick(old);
  assert.equal(old.sites.at(-1).kind, "Champ");
  assert.equal(old.wood, 0);
  assert.equal(old.stone, 0);
  assert.equal(old.level, 2);
});

test("l’ordre du port survit à la reprise sans créer ni payer d’avance des matériaux", () => {
  const town = hamlet();
  assert.ok(chooseVillagePlan(town, "harbor"));
  assert.equal(town.wood, 9);
  assert.equal(town.stone, 4);
  let snapshot;
  globalThis.localStorage = {
    getItem: () => snapshot,
    setItem: (_, data) => (snapshot = data),
  };
  assert.ok(save(town));
  const resumed = load();
  assert.ok(resumed);
  assert.equal(resumed.version, 1);
  assert.equal(resumed.harborFirst, true);
  tick(resumed);
  assert.equal(
    resumed.sites.filter((site) => site.kind === "Maison").length,
    4,
  );
  assert.equal(resumed.wood, 0);
  assert.equal(resumed.stone, 0);
  assert.equal(resumed.level, 2, "le port n’ouvre pas au début des travaux");
});

test("après le port, le champ passe avant le sanctuaire et la préférence se termine", () => {
  const town = hamlet();
  assert.ok(chooseVillagePlan(town, "harbor"));
  tick(town);
  assert.equal(town.sites.at(-1).kind, "Maison");
  assert.equal(chooseVillagePlan(town, "field"), false);
  town.sites.at(-1).built = 1;
  town.t = 19;
  town.wood = 9;
  town.stone = 4;
  tick(town);
  assert.equal(town.level, 3);
  assert.equal(town.sites.at(-1).kind, "Champ");
  assert.equal(town.harborFirst, undefined);
});

test("on peut changer d’avis tant que le chantier suivant n’a pas commencé", () => {
  const town = hamlet();
  assert.ok(chooseVillagePlan(town, "harbor"));
  assert.ok(chooseVillagePlan(town, "field"));
  tick(town);
  assert.equal(town.sites.at(-1).kind, "Champ");
  assert.equal(chooseVillagePlan(town, "harbor"), false);
});

test("à vitesse normale, avancer le port échange du temps contre la sécurité des vivres", () => {
  const field = playTwoMinutes(35, "field");
  const harbor = playTwoMinutes(35, "harbor");
  assert.ok(field.delivery && field.delivery < 18);
  assert.equal(harbor.delivery, field.delivery);
  assert.ok(harbor.port + 10 < field.port);
  assert.ok(harbor.field > field.field + 10);
  assert.equal(field.shortage, 0);
  assert.ok(harbor.shortage > 0);
});
