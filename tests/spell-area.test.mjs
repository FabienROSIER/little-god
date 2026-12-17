import { test } from "node:test";
import assert from "node:assert/strict";
import { impactRadius } from "../src/spell-area.ts";

test("Les contours d’impact indiquent seulement les effets locaux à rayon défini", () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6].map(impactRadius), [
    3.3,
    undefined,
    undefined,
    4,
    1.55,
    2.45,
    undefined,
  ]);
});
