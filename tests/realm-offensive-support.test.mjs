import assert from "node:assert/strict";
import test from "node:test";
import { order, orders, resistance } from "../src/realm.ts";
import { prepareSylve, until } from "./fixtures/sylve.mjs";

const base = prepareSylve(),
  target = 5;
const campaign = () => structuredClone(base);
const attack = (s) => orders(s, target).find((o) => o.id === "attack");
const forecast = (s) => attack(s)?.supportPreview?.();
const options = (s) =>
  orders(s, target).filter((o) => o.id.startsWith("reinforce-"));
const cendre = {
  id: 3,
  name: "Cendre",
  travel: 90,
  inhabitants: 3,
  food: 6,
  force: 6,
};

test("la prévision la plus proche ne dépense et ne crée rien", () => {
  const town = campaign(),
    before = structuredClone(town);
  assert.deepEqual(forecast(town), cendre);
  assert.deepEqual(forecast(town), cendre);
  assert.deepEqual(town, before);
});

test("l’appui annoncé a le même coût et n’agit qu’à sa vraie arrivée", () => {
  const town = campaign(),
    r = town.realm;
  assert.deepEqual(forecast(town), cendre);
  const { food: localFood } = r.lands[3].town;
  const { pop } = r.lands[3];
  assert.match(order(town, target, "attack"), /Offensive/);
  const assault = r.ships.find((f) => f.mission === "attack");
  assert.ok(assault);
  assert.ok(!r.ships.some((f) => f.mission === "support"));
  assert.match(order(town, target, "reinforce-3"), /Renfort/);
  const boat = r.ships.find((f) => f.mission === "support");
  assert.equal(boat.from, 3);
  assert.equal(boat.arrival - r.time, 90);
  assert.equal(r.lands[3].town.food, localFood - 6);
  assert.equal(r.lands[3].pop, pop - 3);
  assert.equal(resistance(r.lands[target], r, assault).force, 35);
  until(town, boat.arrival);
  assert.equal(resistance(r.lands[target], r, assault).force, 41);
});

test("les ports invisibles, affamés, menacés ou en mission ne sont pas annoncés", () => {
  const town = campaign(),
    { realm: r } = town,
    opale = r.lands[1];
  assert.deepEqual(forecast(town), cendre);
  r.lands[3].known = false;
  assert.equal(forecast(town)?.name, "Opale");
  const food = opale.town.food;
  opale.town.food = opale.pop - 1;
  assert.equal(forecast(town), undefined);
  opale.town.food = food;
  r.ships.push({
    from: 6,
    to: 1,
    mission: "raid",
    god: r.lands[6].owner,
    start: r.time,
    arrival: r.time + 80,
    end: r.time + 180,
    strength: 8,
    boost: 0,
  });
  assert.equal(forecast(town), undefined);
  r.ships.pop();
  assert.equal(forecast(town)?.name, "Opale");
  r.ships.push({
    from: 5,
    to: 1,
    mission: "support",
    god: 0,
    start: r.time,
    arrival: r.time + 80,
    end: r.time + 80,
    strength: 0,
    boost: 0,
    detachment: {
      home: 1,
      assaultStart: r.time - 100,
      crew: opale.town.people.slice(0, 3),
      returning: true,
    },
  });
  assert.equal(forecast(town), undefined);
  assert.match(order(town, target, "attack"), /Offensive/);
  assert.deepEqual(
    options(town).map((o) => o.reason),
    ["En mission"],
  );
});

test("un renfort trop tardif avec la marée n’est pas annoncé", () => {
  const town = campaign(),
    { realm: r } = town;
  r.lands[3].known = false;
  r.lands[1].owner = r.lands[3].owner;
  assert.equal(forecast(town)?.name, "Opale");
  r.tide = r.time + 200;
  assert.equal(forecast(town), undefined);
  assert.match(order(town, target, "attack"), /Offensive/);
  assert.deepEqual(
    options(town).map((o) => o.reason),
    ["Trop tard"],
  );
});

test("un port dont les habitants ont peur ne prétend pas pouvoir aider", () => {
  const town = campaign();
  assert.deepEqual(forecast(town), cendre);
  for (const resident of town.realm.lands[3].town.people) resident.fear = 5;
  assert.equal(forecast(town)?.name, "Opale");
  for (const resident of town.realm.lands[1].town.people) resident.fear = 5;
  assert.equal(forecast(town), undefined);
  assert.match(order(town, target, "attack"), /Offensive/);
  assert.ok(options(town).every((o) => o.reason === "Habitants indisponibles"));
});

test("pas d’appui annoncé quand l’offensive est inabordable ou sous trêve", () => {
  const town = campaign(),
    before = town.food;
  assert.deepEqual(forecast(town), cendre);
  town.food = 25;
  assert.equal(forecast(town), undefined);
  assert.equal(attack(town).reason, "Manque de vivres");
  town.food = before;
  assert.deepEqual(forecast(town), cendre);
  town.realm.peace = town.realm.time + 100;
  assert.equal(forecast(town), undefined);
  assert.equal(attack(town).reason, "Trêve active");
});
