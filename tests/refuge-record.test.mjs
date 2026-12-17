import assert from "node:assert/strict";
import test from "node:test";
import { create } from "../src/sim.ts";
import {
  refugeConvoy,
  winter,
  winterAction,
  winterRecord,
  winterScore,
  winterTick,
} from "../src/winter.ts";

function playRefuge(shipments) {
  const village = create(42);
  village.wood = 0;
  const w = winter(village, 42, "refuge");
  while (w.phase === "play") {
    if (w.tree && w.wood < 28 && w.heat > 10) winterAction(w, "chop");
    if (w.heat <= 61) winterAction(w, "feed");
    if (w.fire) winterAction(w, "snow");
    const convoy = refugeConvoy(w);
    if (convoy && shipments.includes(convoy.id) && w.wood >= 24)
      winterAction(w, "deliver");
    winterTick(w, () => {});
  }
  return w;
}

test("une survie sans convoi ne bat pas un Refuge gagné, malgré son score brut", () => {
  const lost = playRefuge([]);
  const won = playRefuge([0, 1]);
  assert.equal(lost.t, 900);
  assert.equal(lost.phase, "lost");
  assert.equal(won.phase, "won");
  assert.ok(winterScore(lost) > winterScore(won));
  assert.equal(winterRecord(lost, 0), 0);
  assert.equal(winterRecord(won, 0), winterScore(won));
  assert.equal(winterRecord(lost, winterScore(won)), winterScore(won));
});

test("l’Hiver classique conserve son record de survie même en cas d’échec", () => {
  const w = winter(create(42), 42);
  while (w.phase === "play") winterTick(w, () => {});
  assert.equal(w.phase, "lost");
  assert.ok(winterScore(w) > 0);
  assert.equal(winterRecord(w, 0), winterScore(w));
});
