import { test } from "node:test";
import assert from "node:assert/strict";
import { canUseVictoryDawn } from "../src/trial.ts";
import { create } from "../src/sim.ts";

test("Une victoire peut secourir un village réellement en danger", () => {
  const town = create(42);
  town.dry = 810;
  const before = structuredClone(town);
  assert.equal(canUseVictoryDawn(town, true, true, 1), true);
  assert.equal(canUseVictoryDawn(town, true, true, 3), true);
  assert.deepEqual(town, before);
  town.dry = 0;
  town.sites.find((b) => b.kind === "Maison").fire = 50;
  assert.equal(canUseVictoryDawn(town, true, true, 1), true);
});

test("Village sain ou ancien débris en feu : rien à secourir dans le résultat", () => {
  const town = create(42);
  assert.equal(canUseVictoryDawn(town, true, true, 2), false);
  const ruined = town.sites.find((b) => b.kind === "Maison");
  ruined.fire = 50;
  ruined.stock = -1;
  assert.equal(canUseVictoryDawn(town, true, true, 2), false);
});

test("Une défaite, une sauvegarde refusée ou aucune Aube ne proposent pas le secours", () => {
  const town = create(42);
  town.dry = 32;
  assert.equal(canUseVictoryDawn(town, false, true, 2), false);
  assert.equal(canUseVictoryDawn(town, true, false, 2), false);
  assert.equal(canUseVictoryDawn(town, true, true, 0), false);
});
