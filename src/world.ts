export type Point = { x: number; z: number };
export const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
export function random(s: { rng: number }) {
  return (s.rng = (Math.imul(1664525, s.rng) + 1013904223) >>> 0) / 4294967296;
}
export function height(seed: number, x: number, z: number) {
  const a = Math.atan2(z, x),
    p = seed % 31,
    r = Math.hypot(x, z * 1.1);
  const shore =
    10 +
    0.65 * Math.sin(3 * a + p) +
    0.44 * Math.cos(5 * a - p) +
    0.24 * Math.sin(9 * a + p);
  const peak = (u: number, v: number, w: number) =>
    Math.exp(-((x - u) ** 2 + (z - v) ** 2) / w);
  const k = Math.sin(p) * 2;
  return Math.min(
    (shore - r) * 0.64 + Math.max(0, shore - r - 1) * 1.85,
    0.8 +
      0.11 * Math.cos(x + p) * Math.sin(z) +
      4.35 * peak(k, -5.1, 3.8) +
      2.7 * peak(k - 2.6, -5, 3) +
      2.1 * peak(k + 2.6, -4.7, 3) +
      1.2 * peak(-6, 1, 6) +
      0.7 * peak(6, 2, 7),
  );
}
