import test from "node:test";
import assert from "node:assert/strict";
import { create } from "../src/sim.ts";
import { winter, winterAction, winterTick } from "../src/winter.ts";

function play(source, seed, scenario, shipments = []) {
  const w = winter(source, seed, scenario);
  const served = [];
  while (w.phase === "play") {
    if (w.tree && w.wood < 46 && w.heat > 10) winterAction(w, "chop");
    if (w.heat <= 61) winterAction(w, "feed");
    if (w.fire) winterAction(w, "snow");
    const slot = w.t < 280 ? 0 : w.t < 530 ? 1 : 2;
    const wood = w.wood;
    if (
      shipments.includes(slot) &&
      !served.includes(slot) &&
      w.wood >= 24 &&
      winterAction(w, "deliver")
    ) {
      assert.equal(w.wood, wood - 12);
      served.push(slot);
    }
    winterTick(w, () => {});
  }
  return { w, served };
}

test("Le Refuge ne se gagne pas en survivant sans ravitailler, l’hiver classique si", () => {
  const s = create(42);
  const before = structuredClone(s);
  const classic = play(s, 42, "classic").w;
  const refuge = play(s, 42, "refuge").w;
  assert.equal(classic.phase, "won");
  assert.equal(refuge.t, 900);
  assert.ok(refuge.heat > 0 && refuge.hearts > 0);
  assert.equal(refuge.phase, "lost");
  assert.deepEqual(s, before);
});

test("Au refuge, les convois coûtent 12 bois, n’acceptent qu’une livraison et repartent à l’heure", () => {
  const s = create(42);
  const w = winter(s, 42, "refuge");
  w.t = 159;
  assert.equal(winterAction(w, "deliver"), false);
  winterTick(w, () => {});
  w.wood = 11;
  assert.equal(winterAction(w, "deliver"), false);
  w.wood = 24;
  assert.equal(winterAction(w, "deliver"), true);
  assert.equal(w.wood, 12);
  assert.equal(winterAction(w, "deliver"), false);
  assert.equal(w.wood, 12);

  const late = winter(s, 42, "refuge");
  late.t = 280;
  assert.equal(winterAction(late, "deliver"), false);
  late.t = 410;
  assert.equal(winterAction(late, "deliver"), true);
  assert.equal(late.wood, 16);

  const classic = winter(s, 42);
  classic.t = 160;
  assert.equal(winterAction(classic, "deliver"), false);
});

test("Deux itinéraires finissent le défi sans toucher au stock de l’île", () => {
  const s = create(42);
  s.wood = 0;
  const before = JSON.stringify(s);
  for (const deliveries of [
    [0, 1],
    [1, 2],
  ]) {
    const { w, served } = play(s, 42, "refuge", deliveries);
    assert.deepEqual(served, deliveries);
    assert.equal(w.phase, "won");
  }
  assert.equal(JSON.stringify(s), before);
});
