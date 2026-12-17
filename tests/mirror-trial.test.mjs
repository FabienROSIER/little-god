import test from "node:test";
import assert from "node:assert/strict";
import * as trial from "../src/trial.ts";

const noop = () => {};
const wait = (t, ticks) => {
  for (let i = 0; i < ticks; i++) trial.step(t, noop);
};

test("attendre la sœur puis contrer une fois brise les deux premiers sceaux pour 15", () => {
  const t = trial.beginMirrors(27);
  const a = t.rifts[0];
  assert.equal(trial.mirrorLink(t, a)?.state, "pending");
  assert.equal(trial.mirrorRemaining(t), 9);
  wait(t, 48);
  const b = t.rifts[1];
  assert.equal(trial.mirrorLink(t, a)?.state, "ready");
  assert.equal(trial.mirrorLink(t, a)?.twin, b);
  assert.equal(a.sequence[0], b.sequence[0]);
  t.energy = 80;
  assert.equal(trial.strike(t, b.id, trial.counters[b.sequence[0]]), "hit");
  assert.equal(t.energy, 65);
  assert.equal(t.mirrors.echoes, 1);
  assert.equal(trial.mirrorRemaining(t), 8);
  assert.equal(t.rifts.length, 0);
});

test("un contre isolé protège le village sans fabriquer un écho", () => {
  const t = trial.beginMirrors(42);
  const a = t.rifts[0];
  assert.equal(trial.strike(t, a.id, trial.counters[a.sequence[0]]), "hit");
  assert.equal(t.rifts.length, 0);
  assert.equal(t.hearts, 3);
  assert.equal(t.mirrors.echoes, 0);
  assert.equal(trial.mirrorRemaining(t), 8);
  wait(t, 16);
  assert.equal(t.rifts.length, 1);
  assert.equal(trial.mirrorLink(t, t.rifts[0]), undefined);
});

test("la météorite peut sauver les cœurs, mais dissipe les échos concernés", () => {
  const t = trial.beginMirrors(99);
  wait(t, 48);
  assert.equal(trial.strike(t, t.rifts[0].id, 5), "hit");
  assert.equal(t.rifts.length, 0);
  assert.equal(t.mirrors.echoes, 0);
  assert.equal(trial.mirrorRemaining(t), 8); // Les deux failles sont un seul duo.
});

function pilot(
  t,
  { paired = false, skip = [], dent = false, emergency = true } = {},
) {
  let wrong = 0;
  const breaches = [];
  for (
    let time = 0;
    time < 1900 && (t.phase === "play" || t.phase === "choose");
    time++
  ) {
    if (t.phase === "choose") {
      const offer = t.offers.includes(2)
        ? 2
        : t.offers.includes(5)
          ? 5
          : (t.offers.find((gift) => gift !== 1) ?? t.offers[0]);
      trial.choose(t, offer);
    }
    trial.step(t, (rift) => breaches.push(rift.id));
    if (t.phase !== "play") continue;
    if (t.orb >= 0) trial.strike(t, -1, -1);
    if (time % 8 !== 0 || t.energy < 15) continue;
    const active = t.rifts.toSorted((a, b) => a.life - b.life);
    const first = active.find((r) => r.id === 5);
    if (dent && first && wrong < 2) {
      assert.equal(
        trial.strike(t, first.id, trial.counters[(first.sequence[0] + 1) % 3]),
        "wrong",
      );
      wrong++;
      continue;
    }
    const allowed = (r) => !skip.includes(trial.mirrorLink(t, r)?.group);
    const link = (r) => trial.mirrorLink(t, r)?.state;
    const target =
      paired && t.mirrors.echoes < 6
        ? (active.find((r) => allowed(r) && link(r) === "ready") ??
          active.find(
            (r) => !link(r) || !allowed(r) || (emergency && r.life <= 24),
          ))
        : active[0];
    if (target)
      assert.equal(
        trial.strike(t, target.id, trial.counters[target.sequence[0]]),
        "hit",
      );
  }
  return breaches;
}

test("les choix de miroir divergent sur trois graines ; les trois classements ne doivent pas changer", () => {
  const legacyScores = {
    27: [7156, 7249, 7156],
    42: [7166, 7269, 7166],
    99: [8892, 9182, 8892],
  };
  for (const [seed, scores] of Object.entries(legacyScores).map(([k, v]) => [
    Number(k),
    v,
  ])) {
    const oldReflex = trial.beginMirrors(seed);
    pilot(oldReflex);
    assert.equal(oldReflex.phase, "lost");
    assert.equal(oldReflex.mirrors.locked, true);
    assert.equal(oldReflex.hearts, 3);
    assert.equal(oldReflex.mirrors.echoes, 0);

    for (const skip of [[], [0, 1, 2]]) {
      const planned = trial.beginMirrors(seed);
      assert.deepEqual(pilot(planned, { paired: true, skip }), []);
      assert.equal(planned.phase, "won");
      assert.ok(planned.mirrors.echoes >= 6);
    }

    const timely = trial.beginMirrors(seed);
    assert.deepEqual(pilot(timely, { paired: true, dent: true }), []);
    assert.equal(timely.phase, "won");
    assert.equal(timely.hearts, 3);
    assert.equal(timely.mirrors.echoes, 6);
    const late = trial.beginMirrors(seed);
    assert.deepEqual(
      pilot(late, { paired: true, dent: true, emergency: false }),
      [5],
    );
    assert.equal(late.phase, "won");
    assert.equal(late.hearts, 2);

    for (const [i, args] of [
      [false, false],
      [true, false],
      [false, true],
    ].entries()) {
      const normal = trial.begin(seed, ...args);
      pilot(normal);
      assert.equal(normal.mirrors, undefined);
      assert.equal(normal.phase, "won");
      assert.equal(normal.score, scores[i]);
    }
  }
});

test("les résultats miroir n’écrivent que leur propre record et les récompenses déjà partagées", () => {
  const legacy = {
    record: 1570,
    hard: 830,
    day: 20799,
    daily: 2040,
    medals: 3,
    winter: 280,
    refuge: 2520,
    wins: 9,
    dawns: 2,
    mirrors: 6532,
  };
  const t = trial.beginMirrors(27);
  t.hard = t.daily = true; // Même ces drapeaux contradictoires ne redirigent pas le score.
  t.score = 99999;
  t.phase = "lost";
  assert.deepEqual(trial.mirrorAward(t, legacy), legacy);
  t.phase = "won";
  t.score = 6977;
  assert.deepEqual(trial.mirrorAward(t, legacy), {
    ...legacy,
    mirrors: 6977,
    wins: 10,
    dawns: 3,
  });
  assert.equal(legacy.mirrors, 6532);
  assert.deepEqual(
    trial.mirrorAward(t, { ...legacy, mirrors: 7700, dawns: 3 }),
    { ...legacy, mirrors: 7700, dawns: 3, wins: 10 },
  );
});
