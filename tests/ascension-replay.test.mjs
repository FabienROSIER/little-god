import test from "node:test";
import a from "node:assert/strict";
import { create, tick, cast, request, chooseVillagePlan } from "../src/sim.ts";
import { realm } from "../src/realm.ts";
import { commerceVictory } from "./fixtures/ascension-victory.mjs";
import { nextAscension } from "../src/ascension.ts";
import { load } from "../src/save.ts";
import { historicalChart, prepareSylve } from "./fixtures/sylve.mjs";
const chart = (s) =>
  realm(s).lands.map(({ id, name, kind, x, z, known }) => ({
    id,
    name,
    kind,
    x,
    z,
    known,
  }));
function openPort(s) {
  for (let i = 0; i < 10000; i++) {
    if (i === 50) cast(s, 1, { x: 2, z: 0 });
    if (i === 180) chooseVillagePlan(s, "harbor");
    if (s.level >= 3) return realm(s);
    const wish = request(s);
    if (wish && (wish.i === 0 || wish.i === 2))
      cast(s, wish.i, wish.target ?? { x: 0, z: 0 });
    tick(s);
  }
  throw Error("Port non atteint.");
}
test("Revanche: même carte au vrai niveau du port mais village, titres et stocks remis à zéro", () => {
  const old = commerceVictory(),
    before = JSON.stringify(old);
  const next = nextAscension(old, "same", () => {
    throw Error("une revanche ne tire pas de graine");
  });
  a.equal(next.seed, old.seed);
  a.equal(next.legacy, (old.legacy ?? 0) + 1);
  a.equal(next.realm, undefined);
  a.equal(next.people.length, 8);
  a.equal(next.wood, 4);
  a.equal(next.favors ?? 0, 0);
  a.equal(next.answeredAt, undefined);
  const legacy = openPort(next);
  a.deepEqual(chart(next), chart(create(old.seed)));
  a.equal(legacy.gold, 50);
  a.deepEqual(legacy.victories, []);
  a.equal(legacy.pacts.length, 0);
  a.equal(JSON.stringify(old), before);
});

test("l’ascension inédite garde son bonus et une vraie autre graine même si le tirage coïncide", () => {
  const old = commerceVictory();
  old.legacy = 3;
  const same = nextAscension(old, "same", () => 42);
  const fresh = nextAscension(old, "new", () => 42);
  const collision = nextAscension(old, "new", () => old.seed);
  a.equal(fresh.seed, 42);
  a.notEqual(collision.seed, old.seed);
  a.equal(same.legacy, 4);
  a.equal(fresh.legacy, 4);
  a.equal(collision.legacy, 4);
  a.equal(realm(same).gold, 80);
  a.equal(realm(fresh).gold, 80);
  a.notDeepEqual(chart(same), chart(fresh));
});

test("la revanche retrouve la carte d’origine effectivement ouverte après migration de l’ancienne grille", () => {
  const historical = prepareSylve(true);
  const coords = (r) => r.lands.map(({ x, z }) => [x, z]);
  a.deepEqual(coords(historical.realm), historicalChart);
  const raw = JSON.stringify(historical);
  globalThis.localStorage = { getItem: () => raw };
  const migrated = load();
  const next = nextAscension(migrated, "same", () => 42);
  a.notDeepEqual(coords(migrated.realm), historicalChart);
  a.deepEqual(coords(openPort(next)), coords(migrated.realm));
  a.equal(next.realm.gold, 50);
});
