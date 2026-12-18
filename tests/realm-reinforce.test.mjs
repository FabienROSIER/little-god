import assert from "node:assert/strict";
import test from "node:test";
import { defense, order, orders, resistance } from "../src/realm.ts";
import { load, save } from "../src/save.ts";
import { playerCrossing } from "../src/voyage-guide.ts";
import {
  historicalChart,
  prepareSylve,
  run,
  until,
} from "./fixtures/sylve.mjs";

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

const oldWorld = prepareSylve(true);
const newWorld = prepareSylve();

function attack(town) {
  assert.match(order(town, 5, "attack"), /Offensive/);
  const assault = town.realm.ships.find((f) => f.mission === "attack");
  assert.ok(assault);
  assert.equal(assault.strength, 35);
  assert.equal(defense(town.realm.lands[5], town.realm), 37);
  return assault;
}
const option = (town, source) =>
  orders(town, 5).find((o) => o.id === "reinforce-" + source);
const fleet = (town, home) =>
  town.realm.ships.find((f) => f.detachment?.home === home);
const finish = (town, assault) => until(town, Math.ceil(assault.end / 10) * 10);

test("sans renfort la bataille serrée se perd, mais l’Élan la gagne en solo", () => {
  const alone = structuredClone(newWorld);
  const attackAlone = attack(alone);
  finish(alone, attackAlone);
  assert.equal(alone.realm.lands[5].owner, 3);

  const divine = structuredClone(newWorld);
  const withMiracle = attack(divine);
  until(divine, withMiracle.end - 40);
  assert.match(order(divine, 5, "surge"), /Élan/);
  finish(divine, withMiracle);
  assert.equal(divine.realm.lands[5].owner, 0);
});

test("nouvelle carte : au même instant l’alliée arrive, la colonie est trop loin", () => {
  const town = structuredClone(newWorld);
  const assault = attack(town);
  run(town, 70);
  const opale = town.realm.lands[1];
  const cendre = town.realm.lands[3];
  assert.match(option(town, 1)?.reason ?? "", /Trop tard/);
  assert.equal(option(town, 3)?.reason, "");

  const localFood = cendre.town.food;
  const pop = cendre.pop;
  const opalePop = opale.pop;
  const capitalFood = town.food;
  assert.match(order(town, 5, "reinforce-3"), /Renfort/);
  const boat = fleet(town, 3);
  assert.ok(boat);
  assert.equal(boat.god, cendre.owner);
  assert.equal(boat.to, 5);
  assert.equal(boat.arrival - town.realm.time, 90);
  assert.ok(
    playerCrossing(boat, town.realm.time),
    "le pavillon allié est visible en route",
  );
  assert.equal(cendre.pop, pop - 3);
  assert.equal(cendre.town.food, localFood - 6);
  assert.equal(town.food, capitalFood);
  assert.equal(opale.pop, opalePop);
  assert.equal(boat.detachment.crew.length, 3);
  const names = new Set(boat.detachment.crew.map((p) => p.name));
  assert.ok(cendre.town.people.every((p) => !names.has(p.name)));
  assert.match(option(town, 3)?.reason ?? "", /En mission/);
  assert.equal(resistance(town.realm.lands[5], town.realm, assault).force, 35);

  until(town, boat.arrival);
  assert.equal(resistance(town.realm.lands[5], town.realm, assault).force, 41);
  finish(town, assault);
  assert.equal(town.realm.lands[5].owner, 0);
  assert.equal(fleet(town, 3)?.detachment.returning, true);
  assert.equal(fleet(town, 3)?.to, 3);
  until(town, Math.ceil(fleet(town, 3).arrival / 10) * 10);
  assert.equal(fleet(town, 3), undefined);
  for (const name of names)
    assert.equal(cendre.town.people.filter((p) => p.name === name).length, 1);
  assert.equal(cendre.town.people.length, cendre.pop);
});

test("sauvegarde de l’ancienne carte et d’un équipage en mer, sans double retour", () => {
  const original = structuredClone(oldWorld);
  assert.deepEqual(
    original.realm.lands.map(({ x, z }) => [x, z]),
    historicalChart,
  );
  const assault = attack(original);
  run(original, 30);
  assert.equal(option(original, 1)?.reason, "");
  assert.match(order(original, 5, "reinforce-1"), /Renfort/);
  const embarked = fleet(original, 1);
  assert.equal(embarked.arrival - embarked.start, 145);
  const town = resume(original);
  assert.notDeepEqual(
    town.realm.lands.map(({ x, z }) => [x, z]),
    historicalChart,
  );
  assert.deepEqual(fleet(town, 1), embarked);
  const crew = fleet(town, 1).detachment.crew;
  const names = new Set(crew.map((p) => p.name));
  assert.equal(town.realm.lands[1].town.people.length, town.realm.lands[1].pop);
  finish(town, assault);
  assert.equal(town.realm.lands[5].owner, 0);
  const returning = resume(town);
  until(returning, Math.ceil(fleet(returning, 1).arrival / 10) * 10);
  run(returning, 100);
  const home = returning.realm.lands[1];
  assert.equal(fleet(returning, 1), undefined);
  for (const name of names)
    assert.equal(home.town.people.filter((p) => p.name === name).length, 1);
});

test("une colonie et une alliée peuvent mettre leurs forces en commun, une équipe par île", () => {
  const town = structuredClone(newWorld);
  const assault = attack(town);
  run(town, 30);
  assert.match(order(town, 5, "reinforce-1"), /Renfort/);
  assert.notEqual(option(town, 1)?.reason, "");
  assert.match(order(town, 5, "reinforce-3"), /Renfort/);
  assert.equal(
    town.realm.ships.filter((f) => f.mission === "support").length,
    2,
  );
  until(town, Math.max(fleet(town, 1).arrival, fleet(town, 3).arrival));
  assert.equal(resistance(town.realm.lands[5], town.realm, assault).force, 47);
  finish(town, assault);
  assert.equal(town.realm.lands[5].owner, 0);
});

test("le pacte rompu retire immédiatement l’appui, même après le débarquement", () => {
  const town = structuredClone(newWorld);
  const assault = attack(town);
  run(town, 30);
  assert.match(order(town, 5, "reinforce-3"), /Renfort/);
  until(town, fleet(town, 3).arrival);
  assert.equal(resistance(town.realm.lands[5], town.realm, assault).force, 41);
  assert.match(order(town, 3, "break"), /Rompre/);
  assert.equal(resistance(town.realm.lands[5], town.realm, assault).force, 35);
  finish(town, assault);
  assert.equal(town.realm.lands[5].owner, 3);
  assert.equal(fleet(town, 3)?.detachment.returning, true);
});

test("rappeler l’offensive fait aussi rentrer les renforts, sans les dédoubler", () => {
  const town = structuredClone(newWorld);
  attack(town);
  run(town, 20);
  assert.match(order(town, 5, "reinforce-1"), /Renfort/);
  run(town, 20);
  assert.match(order(town, 5, "recall"), /Rappeler/);
  run(town, 10);
  assert.equal(fleet(town, 1)?.detachment.returning, true);
  assert.equal(fleet(town, 1)?.to, 1);
  assert.equal(
    town.realm.ships.some((f) => f.mission === "attack"),
    false,
  );
});

test("une garnison moins nombreuse peut perdre son port : le convoi n’arrive alors pas en renfort", () => {
  const town = structuredClone(newWorld);
  const assault = attack(town);
  const donor = town.realm.lands[1];
  const before = defense(donor, town.realm);
  run(town, 20);
  assert.match(order(town, 5, "reinforce-1"), /Renfort/);
  assert.ok(defense(donor, town.realm) < before);
  const rival = town.realm.lands[6];
  const now = town.realm.time;
  const crew = fleet(town, 1).detachment.crew.map((p) => p.name);
  town.realm.ships.push({
    from: rival.id,
    to: donor.id,
    god: rival.owner,
    mission: "raid",
    start: now - 10,
    arrival: now + 1,
    end: now + 5,
    strength: 100,
    boost: 0,
  });
  run(town, 20);
  assert.equal(donor.owner, rival.owner);
  assert.equal(fleet(town, 1)?.detachment.returning, true);
  finish(town, assault);
  assert.equal(town.realm.lands[5].owner, 3);
  assert.equal(fleet(town, 1), undefined);
  for (const name of crew)
    assert.equal(donor.town.people.filter((p) => p.name === name).length, 1);
});

test("après une première victoire, seule la mise en commun de ces deux renforts franchit la nouvelle défense", () => {
  const fortified = structuredClone(newWorld);
  const waters = fortified.realm;
  assert.match(order(fortified, 4, "explore"), /Expédition/);
  run(fortified, 130);
  assert.ok(waters.lands[4].known);
  assert.match(order(fortified, 4, "attack"), /Offensive/);
  run(fortified, 230);
  assert.equal(waters.lands[4].owner, 0);
  assert.equal(defense(waters.lands[5], waters), 44);

  for (const [sources, expected] of [
    [[], false],
    [[1], false],
    [[3], false],
    [[1, 3], true],
  ]) {
    const town = structuredClone(fortified);
    assert.match(order(town, 5, "attack"), /Offensive/);
    const assault = town.realm.ships.find((f) => f.mission === "attack");
    assert.ok(assault);
    assert.equal(assault.strength, 35);
    for (const source of sources)
      assert.match(order(town, 5, "reinforce-" + source), /Renfort/);
    finish(town, assault);
    assert.equal(town.realm.lands[5].owner === 0, expected);
  }
});

test("partir seul sur une cible favorable ménage un allié qui doit défendre son port", () => {
  const prepared = prepareSylve(false, 42);
  for (const callAlly of [false, true]) {
    const town = structuredClone(prepared);
    const waters = town.realm;
    const port = waters.lands[3];
    assert.match(order(town, 5, "attack"), /Offensive/);
    const assault = waters.ships.find((f) => f.mission === "attack");
    assert.ok(assault);
    assert.equal(assault.strength, 35);
    assert.equal(defense(waters.lands[5], waters), 31);
    run(town, 20);
    const food = port.town.food;
    assert.equal(defense(port, waters), 26);
    if (callAlly) {
      assert.match(order(town, 5, "reinforce-3"), /Renfort/);
      assert.equal(port.town.food, food - 6);
      assert.equal(port.pop, 17);
      assert.equal(defense(port, waters), 24);
    }
    const rival = waters.lands[6];
    const start = waters.time;
    // The same credible raid arrives in both cases, after the player decided.
    waters.ships.push({
      from: rival.id,
      to: port.id,
      god: rival.owner,
      mission: "raid",
      start,
      arrival: start + 40,
      end: start + 140,
      strength: 25,
      boost: 0,
    });
    finish(town, assault);
    assert.equal(waters.lands[5].owner, 0);
    assert.equal(port.owner, callAlly ? rival.owner : 1);
  }
});

test("la projection exclut les appuis trop tardifs, perdus, rompus ou rappelés", () => {
  const town = structuredClone(oldWorld);
  const assault = attack(town);
  const waters = town.realm;
  const target = waters.lands[5];
  const status = () => {
    const { force, projectedForce, support } = resistance(
      target,
      waters,
      assault,
    );
    return [
      force,
      projectedForce,
      support?.map((boat) => boat.detachment.home),
    ];
  };
  assert.match(order(town, 5, "reinforce-3"), /Renfort/);
  assert.match(order(town, 5, "reinforce-1"), /Renfort/);
  assert.deepEqual(status(), [35, 47, [3, 1]]);

  const opale = fleet(town, 1);
  const arrival = opale.arrival;
  opale.arrival = assault.end + 1;
  assert.deepEqual(status(), [35, 41, [3]]);
  opale.arrival = arrival;
  waters.lands[1].owner = waters.lands[5].owner;
  assert.deepEqual(status(), [35, 41, [3]]);
  waters.lands[1].owner = 0;

  until(town, fleet(town, 3).arrival);
  assert.deepEqual(status(), [41, 47, [3, 1]]);
  assert.match(order(town, 3, "break"), /Rompre/);
  assert.deepEqual(status(), [35, 41, [1]]);
  until(town, opale.arrival);
  assert.deepEqual(status(), [41, 41, [1]]);

  const recalled = structuredClone(oldWorld);
  const recalledAttack = attack(recalled);
  assert.match(order(recalled, 5, "reinforce-3"), /Renfort/);
  assert.match(order(recalled, 5, "recall"), /Rappeler/);
  run(recalled, 10);
  const afterRecall = resistance(
    recalled.realm.lands[5],
    recalled.realm,
    recalledAttack,
  );
  assert.equal(afterRecall.projectedForce, 35);
  assert.deepEqual(afterRecall.support, []);
});
