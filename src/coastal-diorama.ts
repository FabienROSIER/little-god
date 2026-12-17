import { height } from "./world.ts";

const reefLimit = 11.39;
const shelf = (seed: number, angle: number) =>
  12 + height(seed, 12 * Math.cos(angle), (12 * Math.sin(angle)) / 1.1) / 0.64;

/** A display-only tidal spit. It never replaces dry, simulated terrain. */
export function coastalHeight(seed: number, biome: number) {
  const ordinary = (x: number, z: number) => height(seed, x, z);
  if (biome !== 4) return ordinary;

  // Choose the shallower side facing the chart, leaving the southern quays
  // and the long channels between provinces as they were.
  let center = 0.07;
  let best = Infinity;
  for (const a of [
    0.07,
    0.42,
    0.69,
    Math.PI - 0.07,
    Math.PI - 0.42,
    Math.PI - 0.69,
  ]) {
    const score =
      shelf(seed, a - 0.19) + shelf(seed, a) + shelf(seed, a + 0.19);
    if (score < best) {
      best = score;
      center = a;
    }
  }

  return (x: number, z: number) => {
    const base = ordinary(x, z),
      radius = Math.hypot(x, 1.1 * z);
    if (base >= 0 || radius >= reefLimit) return base;
    const theta = Math.atan2(1.1 * z, x) - center;
    const progress =
      (Math.atan2(Math.sin(theta), Math.cos(theta)) + 0.41) / 0.82;
    if (progress <= 0 || progress >= 1) return base;

    // Below sea level, height tracks distance to the original shoreline.
    // The spit starts against it, curves out offshore, then tapers into an
    // open mouth so the pocket reads as part of the sea, not a second isle.
    const offshore = -base / 0.64;
    const arc =
      0.2 + 1.45 * Math.sin((Math.min(1, 1.35 * progress) * Math.PI) / 2);
    const crest = Math.min(arc, reefLimit - (radius - offshore) - 0.17);
    const shoreTaper = Math.min(1, 0.48 + 6 * progress, 7 * (1 - progress));
    const sand = 0.33 * shoreTaper - 0.58 * ((offshore - crest) / 0.84) ** 2;
    return Math.max(base, Math.min(sand, 0.77 * (reefLimit - radius)));
  };
}
