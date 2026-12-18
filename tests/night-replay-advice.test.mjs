import test from "node:test";
import assert from "node:assert/strict";
import { nightReplayAdvice } from "../src/trial.ts";

test("Rappelle le véritable écart pour battre le record, pas simplement l’égaler", () => {
  assert.match(
    nightReplayAdvice(120, 247),
    /^128 pts pour battre ton record\./,
  );
  assert.match(
    nightReplayAdvice(247, 247),
    /^Un point pour battre ton record\./,
  );
});

test("Au premier score et au nouveau record, explique l’intérêt des séries sans objectif fictif", () => {
  for (const [score, previous] of [
    [247, 0],
    [300, 247],
  ]) {
    const advice = nightReplayAdvice(score, previous);
    assert.doesNotMatch(advice, /battre ton record/);
    assert.match(
      advice,
      /Enchaîne les bons contres : une série rapporte plus\./,
    );
    assert.match(advice, /Ton village est intact\./);
  }
});
