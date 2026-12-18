import type { batch } from "./models.ts";

type Put = ReturnType<typeof batch>["put"];
// Offsets are measured in hull lengths, yaw in radians from the heading.
const lugPanels = [
  [0xffedc1, 0.02, 0.86, 0.81, 0.74, -0.44],
  [0xfff5dc, 0.12, 1.53, 0.56, 0.71, 0.02],
  [0, 0.22, 2.13, 0.48, 0.29, -0.27],
] as const;

export function civilSail(
  put: Put,
  x: number,
  y: number,
  z: number,
  yaw: number,
  flag: number,
  size: number,
  scout: boolean,
) {
  if (scout) {
    // Two cuts open like a folded lug sail instead of disappearing edge-on.
    // Reuse the cargo craft's three box instances.
    for (const [color, side, height, width, h, angle] of lugPanels) {
      const facing = yaw + angle;
      put(
        "box",
        color || flag,
        x + Math.cos(facing) * side * size,
        y + height * size,
        z - Math.sin(facing) * side * size,
        width * size,
        h * size,
        0.14 * size,
        facing,
        -0.18,
      );
    }
    return;
  }
  put(
    "box",
    0xfff5cc,
    x,
    y + 0.95 * size,
    z,
    0.95 * size,
    1.04 * size,
    0.14 * size,
    yaw + 0.48,
  );
  put(
    "box",
    flag,
    x,
    y + 0.97 * size,
    z,
    size,
    0.25 * size,
    0.19 * size,
    yaw + 0.48,
  );
  put(
    "box",
    flag,
    x + 0.2 * size,
    y + 1.62 * size,
    z,
    0.51 * size,
    0.25 * size,
    0.08 * size,
  );
}
