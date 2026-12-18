import { test } from "node:test";
import assert from "node:assert/strict";
import { create, tick } from "../src/sim.ts";

const key = "little-god-v1";

test("une sauvegarde d'un autre onglet ne peut pas être écrasée par une ancienne partie", async () => {
  const values = new Map();
  globalThis.localStorage = {
    getItem: (name) => values.get(name) ?? null,
    setItem: (name, value) => values.set(name, value),
  };
  const old = await import("../src/save.ts?old");
  const other = await import("../src/save.ts?other");
  assert.equal(old.openCampaign(), null);
  const first = create(42);
  assert.equal(old.save(first), true);
  const playedElsewhere = other.openCampaign();
  for (let i = 0; i < 80; i++) tick(playedElsewhere);
  assert.equal(other.save(playedElsewhere), true);
  const committed = values.get(key);
  tick(first);
  assert.equal(old.save(first), false);
  assert.equal(values.get(key), committed);
  assert.equal(other.save(playedElsewhere), true);
  assert.equal(JSON.parse(committed).t, 80);
});

test("une île créée dans un autre onglet protège aussi le titre ancien", async () => {
  const values = new Map();
  globalThis.localStorage = {
    getItem: (name) => values.get(name) ?? null,
    setItem: (name, value) => values.set(name, value),
  };
  const idleTitle = await import("../src/save.ts?idleTitle");
  const activeTitle = await import("../src/save.ts?activeTitle");
  assert.equal(idleTitle.openCampaign(), null);
  assert.equal(activeTitle.openCampaign(), null);
  assert.equal(activeTitle.save(create(32)), true);
  assert.equal(idleTitle.save(create(831)), false);
  assert.equal(JSON.parse(values.get(key)).seed, 32);
});
