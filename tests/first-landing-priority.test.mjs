import assert from "node:assert/strict";
import test from "node:test";
import { cast, chooseVillagePlan, create, request, tick } from "../src/sim.ts";
import * as sea from "../src/realm.ts";
import { load, save } from "../src/save.ts";

function step(s) {
  const wish = request(s);
  if (wish?.i === 0 || wish?.i === 2) {
    cast(s, wish.i, wish.target ?? { x: 0, z: 0 });
  }
  tick(s);
  sea.advance(s);
}
function nativePort() {
  const s = create(1);
  for (let i = 0; i < 5000; i++) {
    if (i === 50) cast(s, 1, { x: 2, z: 0 });
    if (i === 180) chooseVillagePlan(s, "harbor");
    if (s.level === 3) {
      sea.realm(s);
      return s;
    }
    step(s);
  }
  throw Error("Port non atteint.");
}
function explore(s, id) {
  while (sea.orders(s, id).find((x) => x.id === "explore")?.reason) step(s);
  assert.match(sea.order(s, id, "explore"), /Expédition/);
  const f = s.realm.ships.find((f) => f.mission === "explore" && f.to === id);
  assert.ok(f);
  return Math.ceil(f.end / 10) * 10;
}
const landing = (s) => s.realm.landingPriority;

test("la vraie reconnaissance accorde une priorité unique, jamais au clic ni dans la brume", () => {
  const s = nativePort();
  assert.equal(landing(s), undefined);
  const at = explore(s, 2);
  assert.equal(landing(s), undefined);
  assert.equal(sea.firstLandingPriorityText?.(s, 2), undefined);
  while (s.realm.time < at) step(s);
  assert.equal(s.realm.lands[2].known, true);
  assert.deepEqual(landing(s), { land: 2, recognizedAt: at });
  assert.match(sea.firstLandingPriorityText(s, 2), /Priorité/);
  assert.doesNotMatch(sea.firstLandingPriorityText(s, 2), /niveau 4/i);
  assert.equal(sea.firstLandingPriorityText(s, 8), undefined);
  const next = explore(s, 8);
  while (s.realm.time < next) step(s);
  assert.ok(s.realm.lands[8].known);
  assert.deepEqual(landing(s), { land: 2, recognizedAt: at });
});

test("une rencontre rivale ne consomme pas la seule priorité ; elle peut relever une autre terre", () => {
  const s = nativePort();
  const foe = explore(s, 6);
  while (s.realm.time < foe) step(s);
  assert.ok(s.realm.lands[6].owner > 0);
  assert.equal(landing(s), undefined);
  const shore = explore(s, 8);
  while (s.realm.time < shore) step(s);
  assert.equal(s.realm.lands[8].owner, -1);
  assert.deepEqual(landing(s), { land: 8, recognizedAt: shore });
});

test("l’Atlas ouvert tôt conserve deux vraies fondations payantes ; les rivaux naviguent encore", () => {
  const s = nativePort();
  const at = explore(s, 2);
  while (s.realm.time < at) step(s);
  const opponents = new Set();
  while (s.level < 4) {
    step(s);
    for (const f of s.realm.ships) {
      if (f.god > 0) opponents.add(f);
    }
  }
  assert.equal(s.realm.lands[2].owner, -1);
  assert.equal(s.realm.lands[2].known, true);
  assert.equal(s.realm.lands[1].owner, -1);
  assert.equal(sea.orders(s, 2).find((o) => o.id === "settle").reason, "");
  assert.ok([...opponents].some((f) => f.mission === "raid"));
  assert.ok([...opponents].some((f) => f.mission === "colonize" && f.to === 8));
  const before = [s.wood, s.food, s.stone, s.people.length];
  assert.match(sea.order(s, 1, "settle"), /Fonder/);
  assert.deepEqual(
    [s.wood, s.food, s.stone, s.people.length],
    before.map((v, i) => v - [18, 24, 6, 5][i]),
  );
  assert.equal(
    s.realm.ships.find((f) => f.god === 0 && f.mission === "colonize").founders
      .length,
    5,
  );
  assert.equal(landing(s), null);
});

test("60 secondes dès que le vrai ordre est payable, et pas de renouvellement au reload", () => {
  const s = nativePort();
  const at = explore(s, 2);
  while (s.realm.time < at || s.people.length < 12) step(s);
  assert.equal(s.level, 3);
  s.level = 4;
  s.food = 0;
  while (s.realm.time % 10 !== 9) sea.advance(s);
  sea.advance(s);
  const hard = s.realm.time + 900;
  assert.equal(landing(s)?.cap, hard);
  assert.equal(landing(s)?.until, undefined);
  assert.match(sea.firstLandingPriorityText(s, 2), /Prépare/);
  for (let i = 0; i < 100; i++) sea.advance(s);
  const fundedAt = s.realm.time + 10;
  s.food = 60;
  s.wood = 30;
  s.stone = 10;
  while (s.realm.time < fundedAt) sea.advance(s);
  assert.equal(landing(s).until, fundedAt + 600);
  assert.match(sea.firstLandingPriorityText(s, 2), /60 s/);
  assert.equal(sea.firstLandingPriorityCountdown(s).land.id, 2);
  assert.equal(sea.firstLandingPriorityCountdown(s).ticks, 600);
  const prev = globalThis.localStorage;
  let stored;
  globalThis.localStorage = {
    getItem: () => stored,
    setItem: (key, v) => {
      stored = v;
    },
  };
  try {
    assert.equal(save(s), true);
    const resumed = load();
    assert.deepEqual(landing(resumed), landing(s));
    assert.deepEqual(
      resumed.realm.lands.map((l) => l.owner),
      s.realm.lands.map((l) => l.owner),
    );
    for (let i = 0; i < 600; i++) sea.advance(resumed);
    assert.equal(landing(resumed), null);
    assert.equal(sea.firstLandingPriorityText(resumed, 2), undefined);
    assert.equal(sea.firstLandingPriorityCountdown(resumed), undefined);
    assert.equal(save(resumed), true);
    assert.equal(landing(load()), null);
  } finally {
    if (prev === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = prev;
  }
});

test("l’inaccessibilité de Fonder ne garde pas la terre à vie et un ancien monde n’acquiert pas de droit rétroactif", () => {
  const s = nativePort();
  const at = explore(s, 2);
  while (s.realm.time < at) step(s);
  const older = structuredClone(s);
  // Keep the witness shore empty so expiry cannot be mistaken for occupation.
  s.realm.next = 999_999;
  delete older.realm.landingPriority;
  assert.equal(sea.firstLandingPriorityText?.(older, 2), undefined);
  s.level = 4;
  s.food = 0;
  while (s.realm.time % 10 !== 9) sea.advance(s);
  sea.advance(s);
  const cap = landing(s)?.cap;
  assert.equal(Number.isSafeInteger(cap), true);
  while (s.realm.time < cap) sea.advance(s);
  assert.equal(landing(s), null);
  s.food = 60;
  s.wood = 30;
  const secondDiscovery = explore(s, 8);
  while (s.realm.time < secondDiscovery) sea.advance(s);
  assert.equal(s.realm.lands[8].known, true);
  assert.equal(s.realm.lands[8].owner, -1);
  assert.equal(landing(s), null);
  const prev = globalThis.localStorage;
  let stored = JSON.stringify(older);
  globalThis.localStorage = { getItem: () => stored };
  try {
    const restored = load();
    assert.equal(landing(restored), undefined);
    assert.equal(restored.realm.lands[2].owner, -1);
    older.realm.landingPriority = { land: 999, cap: 1234 };
    stored = JSON.stringify(older);
    assert.ok(load().realm);
    assert.equal(landing(load()), null);
  } finally {
    if (prev === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = prev;
  }
});

test("la terre cesse d’être prioritaire au niveau 3 même si le joueur ne bâtit pas", () => {
  const s = nativePort();
  const arrived = explore(s, 2);
  while (s.realm.time < arrived) sea.advance(s);
  s.realm.next = 999_999;
  while (s.realm.time < arrived + 7190) sea.advance(s);
  assert.match(sea.firstLandingPriorityText(s, 2), /1 s/);
  while (s.realm.time < arrived + 7200) sea.advance(s);
  assert.equal(landing(s), null);
  assert.equal(sea.firstLandingPriorityText(s, 2), undefined);
});

test("si tout devient payable à une seconde du plafond, la priorité n’en promet qu’une", () => {
  const s = nativePort();
  const arrived = explore(s, 2);
  while (s.realm.time < arrived || s.people.length < 12) step(s);
  s.realm.next = 999_999;
  s.level = 4;
  s.food = 0;
  while (s.realm.time % 10 !== 9) sea.advance(s);
  sea.advance(s);
  const cap = landing(s).cap;
  while (s.realm.time < cap - 20) sea.advance(s);
  s.food = 60;
  s.wood = 30;
  s.stone = 10;
  while (s.realm.time < cap - 10) sea.advance(s);
  assert.equal(landing(s).until, cap);
  assert.equal(
    sea.firstLandingPriorityText(s, 2),
    "Priorité de fondation · 1 s.",
  );
});
