import { test } from "node:test";
import assert from "node:assert/strict";
import { create, populate } from "../src/sim.ts";
import { advance, generate, orders } from "../src/realm.ts";
import { takeOrder, replayPoint } from "../src/turning-point.ts";
import { CAMPAIGN_SAVE_KEY, selectCampaignWriting, save } from "../src/save.ts";

function ready() {
  const town = create(42);
  Object.assign(town, { level: 4, wood: 80, stone: 60, food: 140 });
  populate(town, 12 - town.people.length);
  town.realm = generate(42);
  town.realm.lands[0].pop = town.people.length;
  assert.equal(orders(town, 1).find((o) => o.id === "settle").reason, "");
  return town;
}

test("un vrai départ archive la décision précédente, avec tout son équipage", () => {
  const s = ready();
  const before = structuredClone(s);
  takeOrder(s, 1, "settle");
  const departure = s.realm.ships.find((f) => f.mission === "colonize");
  assert.equal(departure.founders.length, 5);
  assert.equal(s.people.length, before.people.length - 5);
  assert.equal(s.food, before.food - 24);
  assert.ok(s.turningPoint);
  assert.equal(replayPoint(s), null, "pas de rejeu avant un titre");
  s.realm.victories.push("Commerce");
  const reel = replayPoint(s);
  assert.equal(reel.island, 1);
  assert.deepEqual(reel.state, before);
  takeOrder(reel.state, 1, "settle");
  while (reel.state.realm.time <= Math.ceil(departure.end / 10) * 10)
    advance(reel.state);
  assert.equal(reel.state.realm.lands[1].owner, 0);
  assert.equal(
    s.realm.lands[1].owner,
    -1,
    "les suites des deux états sont isolées",
  );
});

test("pas d’archive sur refus, sur un départ ultérieur, ou dans un rejeu", () => {
  const s = ready();
  s.food = 0;
  takeOrder(s, 1, "settle");
  assert.equal(s.turningPoint, undefined);
  s.food = 140;
  takeOrder(s, 1, "settle");
  const first = s.turningPoint;
  assert.ok(first);
  s.realm.lands[2].known = true;
  populate(s, 8);
  takeOrder(s, 2, "settle");
  assert.equal(s.turningPoint, first);
  const c = ready();
  selectCampaignWriting(false);
  try {
    takeOrder(c, 1, "settle");
    assert.equal(c.realm.ships.at(-1).founders.length, 5);
    assert.equal(c.turningPoint, undefined);
  } finally {
    selectCampaignWriting(true);
  }
});

test("une copie étrangère, invalide ou trop grosse ne s’ouvre pas", () => {
  const s = ready();
  takeOrder(s, 1, "settle");
  s.realm.victories.push("Commerce");
  const point = s.turningPoint;
  assert.ok(point);
  assert.ok(replayPoint(s));
  for (const data of [
    null,
    {},
    { ...point.snapshot, log: [" ".repeat(200000)] },
    { ...point.snapshot, turningPoint: point },
  ]) {
    s.turningPoint = { ...point, snapshot: data };
    assert.equal(replayPoint(s), null);
  }
  s.turningPoint = point;
  s.seed++;
  assert.equal(replayPoint(s), null);
});

test("le mode de rejeu interdit toute écriture vers la campagne principale", () => {
  const stored = JSON.stringify(ready());
  let writes = 0;
  const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: () => stored,
      setItem: () => {
        writes++;
      },
    },
  });
  const practice = ready();
  selectCampaignWriting(false);
  try {
    assert.equal(save(practice), false);
    assert.equal(localStorage.getItem(CAMPAIGN_SAVE_KEY), stored);
    assert.equal(writes, 0);
  } finally {
    selectCampaignWriting(true);
    if (previous) Object.defineProperty(globalThis, "localStorage", previous);
    else delete globalThis.localStorage;
  }
});

test("si le bonus de rejeu dépasse le quota, la vraie fondation est quand même sauvegardée", () => {
  const town = ready();
  takeOrder(town, 1, "settle");
  assert.ok(town.turningPoint);
  let stored = JSON.stringify(ready());
  let writes = 0;
  const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: () => stored,
      setItem: (key, raw) => {
        assert.equal(key, CAMPAIGN_SAVE_KEY);
        writes++;
        if (JSON.parse(raw).turningPoint)
          throw new DOMException("stockage plein", "QuotaExceededError");
        stored = raw;
      },
    },
  });
  try {
    assert.equal(save(town), true);
    assert.equal(writes, 2);
    assert.equal(JSON.parse(stored).turningPoint, undefined);
    assert.equal(town.turningPoint, undefined);
    assert.equal(JSON.parse(stored).realm.ships[0].founders.length, 5);
  } finally {
    if (previous) Object.defineProperty(globalThis, "localStorage", previous);
    else delete globalThis.localStorage;
  }
});

test("le premier titre en essai n’annonce pas une Ascension indisponible", () => {
  const town = ready();
  takeOrder(town, 1, "settle");
  town.realm.victories.push("Commerce");
  const baseline = JSON.stringify(town);
  const audition = replayPoint(town).state;
  audition.level = 5;
  audition.realm.pacts = [1, 2, 3, 4, 5];
  audition.realm.time = 9;
  const normal = structuredClone(audition);
  advance(audition);
  advance(normal);
  assert.equal(audition.realm.victories[0], "Diplomatie");
  assert.deepEqual(audition.realm.victories, normal.realm.victories);
  assert.match(audition.realm.history[0], /Diplomatie.*essai/i);
  assert.doesNotMatch(audition.realm.history[0], /Ascension/);
  assert.match(normal.realm.history[0], /Ascension disponible/);
  assert.equal(JSON.stringify(town), baseline);
});
