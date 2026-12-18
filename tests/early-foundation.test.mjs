import assert from "node:assert/strict";
import { test } from "node:test";
import { advance, generate, order, orders } from "../src/realm.ts";
import { create, populate } from "../src/sim.ts";
import { replayPoint, takeOrder } from "../src/turning-point.ts";

function ready(level = 3, people = 12) {
  const town = create(42);
  Object.assign(town, { level, wood: 80, stone: 60, food: 140 });
  populate(town, people - town.people.length);
  town.realm = generate(42);
  town.realm.lands[0].pop = town.people.length;
  for (const id of [1, 2])
    Object.assign(town.realm.lands[id], { owner: -1, known: true });
  return town;
}
const command = (s, id, key) => orders(s, id).find((o) => o.id === key);
const colonist = (r) =>
  r.ships.find((f) => f.god === 0 && f.mission === "colonize");

test("au niveau 3 douze habitants peuvent envoyer cinq des leurs pour fonder", () => {
  const s = ready();
  const names = s.people.slice(-5).map((p) => p.name);
  assert.equal(command(s, 1, "settle").reason, "");
  const stock = [s.wood, s.stone, s.food];
  takeOrder(s, 1, "settle");
  assert.deepEqual(
    colonist(s.realm).founders.map((p) => p.name),
    names,
  );
  assert.equal(s.people.length, 7);
  assert.deepEqual(
    [s.wood, s.stone, s.food],
    stock.map((v, i) => v - [18, 6, 24][i]),
  );
  assert.equal(
    s.realm.lands[1].owner,
    -1,
    "la colonie n’apparaît pas avant accostage",
  );
  while (colonist(s.realm)) advance(s);
  assert.equal(s.realm.lands[1].owner, 0);
  assert.equal(command(s, 1, "route").reason, "Village niveau 4");
});

test("une première escale en mer ou établie bloque un second départ jusqu’au niveau 4", () => {
  const s = ready(3, 19);
  takeOrder(s, 1, "settle");
  const checkBlocked = () => {
    assert.match(command(s, 2, "settle").reason, /niveau 4/i);
    const before = [
      s.food,
      s.wood,
      s.stone,
      s.people.length,
      s.realm.ships.length,
    ];
    order(s, 2, "settle");
    assert.deepEqual(
      [s.food, s.wood, s.stone, s.people.length, s.realm.ships.length],
      before,
    );
  };
  checkBlocked();
  while (colonist(s.realm)) advance(s);
  checkBlocked();
  s.level = 4;
  assert.equal(command(s, 2, "settle").reason, "");
});

test("effectif et port restent obligatoires pour une première fondation", () => {
  for (const s of [ready(3, 11), ready(2, 12)]) {
    const food = s.food;
    assert.ok(command(s, 1, "settle")?.reason ?? true);
    order(s, 1, "settle");
    assert.equal(s.food, food);
    assert.equal(colonist(s.realm), undefined);
  }
  const poor = ready();
  poor.wood = 1;
  assert.ok(command(poor, 1, "settle").reason);
  order(poor, 1, "settle");
  assert.equal(poor.wood, 1);
  assert.equal(colonist(poor.realm), undefined);
});

test("le mode de rejeu conserve un départ niveau 3 avant de relâcher les cinq colons", () => {
  const s = ready();
  takeOrder(s, 1, "settle");
  s.realm.victories.push("Commerce");
  const replay = replayPoint(s);
  assert.equal(replay?.state.level, 3);
  assert.equal(replay?.state.people.length, 12);
  assert.equal(s.people.length, 7);
  assert.equal(replay?.state.realm.ships.length, 0);
});

test("une reconnaissance réelle ouvre la fondation N3, quelle que soit sa destination", () => {
  const s = ready();
  s.realm = generate(42);
  const target = s.realm.lands.find((l) => l.id && l.known && l.owner === -1);
  const unknown = s.realm.lands.find((l) => l.id && !l.known && l.owner > 0);
  assert.ok(target && unknown && target.id !== unknown.id);
  assert.match(command(s, target.id, "settle").reason, /reconnaissance/i);
  order(s, unknown.id, "explore");
  assert.match(
    command(s, target.id, "settle").reason,
    /reconnaissance/i,
    "pas de raccourci avant le débarquement",
  );
  while (!s.realm.lands[unknown.id].known && s.realm.time < 1000) advance(s);
  assert.equal(s.realm.lands[unknown.id].known, true);
  assert.equal(command(s, target.id, "settle").reason, "");
});
