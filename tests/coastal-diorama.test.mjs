import { test } from "node:test";
import assert from "node:assert/strict";
import { height } from "../src/world.ts";
import { coastalHeight } from "../src/coastal-diorama.ts";

const seeds = [30846, 63394, 63365, 47613, 47627, 122974];
const point = (r, a) => [r * Math.cos(a), (r * Math.sin(a)) / 1.1];
test("Les lagons ont un cordon de sable et un chenal vers la haute mer", () => {
  for (const seed of seeds) {
    const lagoon = coastalHeight(seed, 4);
    let pockets = 0;
    for (let i = 0; i < 160; i++) {
      const a = (i * Math.PI) / 80;
      let gap = false;
      for (let r = 8; r < 11.4; r += 0.075) {
        const [x, z] = point(r, a);
        const base = height(seed, x, z),
          coast = lagoon(x, z);
        if (base < -0.22 && coast < -0.16) gap = true;
        if (gap && base < -0.26 && coast > 0.1) {
          pockets++;
          break;
        }
      }
    }
    assert.ok(
      pockets >= 5,
      `le contour ${seed} doit ouvrir une vraie poche d’eau`,
    );
  }
});

test("Le diorama n’altère ni la terre jouable, ni les grands chenaux, ni les autres biomes", () => {
  for (const seed of seeds) {
    const lagoon = coastalHeight(seed, 4),
      forest = coastalHeight(seed, 1),
      rock = coastalHeight(seed, 3);
    for (let a = 0; a <= 2 * Math.PI; a += 0.07)
      for (let r = 0; r <= 14; r += 0.13) {
        const [x, z] = point(r, a),
          base = height(seed, x, z);
        if (base >= 0 || r >= 11.39) assert.equal(lagoon(x, z), base);
        assert.equal(forest(x, z), base);
        assert.equal(rock(x, z), base);
      }
  }
});
