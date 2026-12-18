import test from "node:test";
import assert from "node:assert/strict";
import { create } from "../src/sim.ts";
import { refugeReplayHint, winter, winterAction, winterTick } from "../src/winter.ts";

function finish(deliveries, stopOnCold = false, scenario = "refuge") {
  const w = winter(create(42), 42, scenario);
  while (w.phase === "play") {
    if (!stopOnCold) {
      if (w.tree && w.wood < 46 && w.heat > 10) winterAction(w, "chop");
      if (w.heat <= 61) winterAction(w, "feed");
    }
    if (w.fire) winterAction(w, "snow");
    if (deliveries.includes(w.t)) assert.ok(winterAction(w, "deliver"));
    winterTick(w, () => {});
  }
  return w;
}

test("Le Refuge suggère un créneau réellement manqué, pas de couper plus de bois", () => {
  const w = finish([160]);
  assert.equal(w.phase, "lost");
  assert.equal(w.t, 900);
  assert.ok(w.wood >= 12);
  assert.equal(refugeReplayHint(w),
    "Au prochain essai, réserve 12 bois pour le convoi de 41 à 53 s.");
  assert.equal(refugeReplayHint(finish([])),
    "Au prochain essai, réserve 12 bois pour le convoi de 16 à 28 s.");
});

test("Le froid, le Grand Hiver et une victoire n’affichent pas le conseil du Refuge", () => {
  const cold = finish([], true);
  assert.equal(cold.heat, 0);
  assert.equal(refugeReplayHint(cold), "");
  assert.equal(refugeReplayHint(finish([160, 410])), "");
  assert.equal(refugeReplayHint(finish([], false, "classic")), "");
});
