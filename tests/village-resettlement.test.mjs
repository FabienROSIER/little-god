import test from "node:test";
import assert from "node:assert/strict";
import {
  cast,
  create,
  startVillageReturn,
  settleVillageReturn,
  tick,
} from "../src/sim.ts";
import { advance, realm } from "../src/realm.ts";
import { load, save } from "../src/save.ts";

function emptyVillage(food = 0, energy = 0) {
  const s = create(42);
  Object.assign(s, { food: 0, event: 99999, birth: 99999, dry: 220, level: 4 });
  for (const p of s.people) Object.assign(p, { hunger: 109.5, wait: 10000 });
  realm(s);
  for (let i = 0; i < 10; i++) {
    tick(s);
    advance(s);
  }
  assert.equal(s.people.length, 0);
  assert.ok(s.log.every((m) => m.endsWith("a disparu.")));
  Object.assign(s, { food, energy });
  let data = "";
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: () => data,
      setItem: (_, v) => {
        data = v;
      },
    },
  });
  return s;
}
function campaignSteps(s, n) {
  for (let i = 0; i < n; i++) {
    tick(s);
    settleVillageReturn(s);
    advance(s);
  }
}

test("Sauvegarde v1 : un débit, une arrivée après 120 vrais pas", () => {
  const old = emptyVillage(16);
  assert.equal(Object.hasOwn(old, "resettlementAt"), false);
  assert.ok(save(old));
  const s = load();
  const ownership = s.realm.lands.map((l) => [l.id, l.owner]);
  assert.ok(startVillageReturn(s));
  assert.deepEqual(
    [s.food, s.resettlementAt, startVillageReturn(s)],
    [8, 130, false],
  );
  campaignSteps(s, 45);
  assert.ok(save(s));
  const inFlight = load();
  assert.deepEqual(
    [inFlight.t, inFlight.resettlementAt, startVillageReturn(inFlight)],
    [55, 130, false],
  );
  campaignSteps(inFlight, 74);
  assert.equal(inFlight.people.length, 0);
  campaignSteps(inFlight, 1);
  assert.deepEqual(
    [
      inFlight.t,
      inFlight.food,
      inFlight.people.length,
      inFlight.resettlementAt,
    ],
    [130, 8, 4, undefined],
  );
  assert.deepEqual(
    inFlight.realm.lands.map((l) => [l.id, l.owner]),
    ownership,
  );
  assert.ok(save(inFlight));
  const finished = load();
  assert.equal(startVillageReturn(finished), false);
  assert.equal(finished.food, 8);
  campaignSteps(finished, 20);
  assert.equal(finished.people.length, 4);
  assert.equal(finished.resettlementAt, undefined);
});
test("De 0 énergie/0 vivres, Nourriture débloque la réservation sans triche", () => {
  const s = emptyVillage();
  assert.equal(startVillageReturn(s), false);
  campaignSteps(s, 327);
  assert.equal(cast(s, 2, { x: 0, z: 0 }), false);
  campaignSteps(s, 1);
  assert.ok(cast(s, 2, { x: 0, z: 0 }));
  assert.equal(s.food, 18);
  assert.ok(startVillageReturn(s));
  campaignSteps(s, 120);
  assert.deepEqual([s.food, s.people.length], [10, 4]);
});
test("Les ticks d’un défi ne font pas accoster les arrivants", () => {
  const s = emptyVillage(8);
  assert.ok(startVillageReturn(s));
  const trial = structuredClone(s);
  for (let i = 0; i < 240; i++) tick(trial);
  assert.equal(trial.people.length, 0);
  assert.deepEqual([s.resettlementAt, s.t, s.people.length], [130, 10, 0]);
});
test("Un mauvais horaire n’efface ni la sauvegarde ni ses îles", () => {
  for (const stamp of [null, "130", -1, 999999]) {
    const s = emptyVillage(8);
    s.resettlementAt = stamp;
    save(s);
    const v = load();
    assert.ok(v.realm);
    assert.equal(v.resettlementAt, undefined);
    assert.ok(startVillageReturn(v));
  }
});
