import type { batch } from "./models.ts";

type Put = ReturnType<typeof batch>["put"];

const ease = (value: number) => {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
};

// A single toy-like lift through the line, timed from the real landing.
export function boardingGuard(elapsed: number, column: number, reduced: boolean) {
  if (elapsed < 0) return 0;
  if (reduced) return 1;
  const delay = column * 1.65;
  const lift = ease((elapsed - delay) / 12);
  const settle = ease((elapsed - 46 - delay) / 18);
  return -0.75 + lift * (1.75 - 0.75 * settle);
}

export function boardingFigure(
  put: Put,
  x: number,
  y: number,
  z: number,
  color: number,
  stride: number,
  approaches: boolean,
  guard = 0,
) {
  for (const leg of [-1, 1])
    put(
      "pole",
      0x56352a,
      x + (approaches ? 0.062 : 0.045) * leg,
      y - 0.06,
      z + leg * stride,
      approaches ? 0.086 : 0.075,
      0.14,
      0.08,
    );
  if (approaches) {
    // Toy-like lacquered armour: broader stance, faceted helm, and a
    // tall shield instead of the villagers' flat cap. No extra instances.
    put("pole", color, x, y + 0.078, z, 0.25, 0.22, 0.22);
    put("ball", 0xffbe86, x, y + 0.25, z + 0.027, 0.195, 0.2, 0.194);
    put("stone", 0x344452, x, y + 0.365, z, 0.267, 0.218, 0.246, 0.35);
    put(
      "box",
      0xf0cd91,
      x - 0.09,
      y + 0.131 + 0.115 * guard,
      z + 0.142 - 0.020 * guard,
      0.18,
      0.273,
      0.048,
      0.28 - 0.14 * guard,
      -0.13 + 0.12 * guard,
      -0.54 * guard,
    );
  } else {
    put("pole", color, x, y + 0.08, z, 0.21, 0.2, 0.2);
    put("ball", 0xffbe86, x, y + 0.26, z, 0.21);
    // Wide woven coifs identify the locals behind the line of tall shields.
    // Reuse the pole mesh for two facets, without increasing the batch count.
    put("pole", color, x, y + 0.319, z + 0.023, 0.298, 0.039, 0.286);
    put("pole", 0xb18a52, x, y + 0.365, z, 0.162, 0.093, 0.166);
  }
}
