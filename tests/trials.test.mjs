import test from "node:test";
import assert from "node:assert/strict";
import {
  begin,
  choose,
  counters,
  step,
  strike,
  meteorCost,
} from "../src/trial.ts";

test("Le défi quotidien garde sa séquence et les failles expirées retirent des cœurs", () => {
  const t = begin(99, false, true),
    copy = begin(99, false, true);
  let impacts = 0;
  for (let i = 0; i < 600; i++) {
    step(t, () => impacts++);
    step(copy, () => {});
    assert.deepEqual(t, copy);
  }
  assert.equal(t.phase, "lost");
  assert.equal(impacts, 3);
  assert.equal(t.hearts, 0);
  assert.equal(strike(t, 0, 0), "idle");
});

test("Un contre raté réduit la marge et la météorite vide la zone", () => {
  const t = begin(27);
  const r = t.rifts[0];
  assert.equal(strike(t, r.id, counters[(r.sequence[0] + 1) % 3]), "wrong");
  assert.equal(r.life, r.max - 15);
  assert.equal(t.energy, 95);
  for (let i = 0; i < 49; i++) step(t, () => {});
  assert.equal(t.rifts.length, 2);
  assert.equal(strike(t, r.id, 5), "hit");
  assert.equal(t.rifts.length, 0);
  assert.equal(t.energy, 30);
  assert.equal(t.score, 100);
  t.gifts = [3];
  assert.equal(meteorCost(t), 45);
});

test("Trois vagues gagnables sans dégâts, choix uniques, collecte et gardien mobile", () => {
  for (const hard of [false, true])
    for (let seed = 0; seed < 32; seed++) {
      const t = begin(seed, hard);
      let bosses = 0,
        stars = 0;
      for (let time = 0; time < 1800 && t.phase !== "won"; time++) {
        if (t.phase === "choose") {
          assert.equal(t.offers.length, 3);
          assert.ok(t.offers.every((v) => !t.gifts.includes(v)));
          choose(t, 99);
          assert.equal(t.phase, "choose");
          choose(t, t.offers[0]);
        }
        step(t, () => assert.fail("Impact imprévu"));
        const spots = t.rifts.map((r) => r.slot);
        assert.equal(new Set(spots).size, spots.length);
        if (t.orb >= 0) {
          assert.ok(!spots.includes(t.orb));
          assert.equal(strike(t, -1, -1), "orb");
          stars++;
        }
        if (time % 9 !== 0 || !t.rifts.length || t.energy < 15) continue;
        const r = t.rifts[0],
          pos = r.slot;
        if (r.boss) bosses++;
        assert.equal(strike(t, r.id, counters[r.sequence[0]]), "hit");
        if (r.boss && r.sequence.length) assert.notEqual(pos, r.slot);
      }
      assert.equal(t.phase, "won");
      assert.equal(bosses, hard ? 7 : 5);
      assert.equal(t.gifts.length, 2);
      assert.ok(stars > 0 && t.best > 20);
    }
});

test("Le gardien suffit à vaincre le joueur si son compteur expire", () => {
  const t = begin(98);
  t.rifts = [];
  t.wave = 3;
  t.remaining = 1;
  t.spawn = 0;
  step(t, () => {});
  const boss = t.rifts[0];
  assert.ok(boss.boss);
  strike(t, boss.id, 5);
  assert.equal(boss.sequence.length, 4);
  for (let i = 0; i < 200; i++) step(t, () => {});
  assert.equal(t.phase, "lost");
});

import { create, tick } from "../src/sim.ts";
import { winter, winterTick, winterAction } from "../src/winter.ts";

test("Grand Hiver : pertes, préparation et défense sur une copie de la cité", () => {
  const s = create(42);
  for (let i = 0; i < 23000; i++) tick(s);
  const before = structuredClone(s);
  const abandoned = winter(s, 42);
  for (let i = 0; i < 900; i++) winterTick(abandoned, () => {});
  assert.equal(abandoned.phase, "lost");
  assert.equal(abandoned.hearts, 0);
  const w = winter(s, 42);
  assert.ok(winterAction(w, "guard"));
  assert.equal(winterAction(w, "guard"), false);
  for (let i = 0; i < 900; i++) {
    if (i % 10 === 0) {
      if (w.tree && w.wood < 24) winterAction(w, "chop");
      if (w.heat <= 64) winterAction(w, "feed");
      if (w.fire) winterAction(w, "snow");
    }
    winterTick(w, () => {});
  }
  assert.equal(w.phase, "won");
  assert.equal(w.saved, 7);
  assert.ok(w.heat > 0 && w.wood >= 0 && w.cut > 0);
  assert.deepEqual(s, before);
});
