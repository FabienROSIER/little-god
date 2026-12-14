import type * as T from "three";
export function sunlight(t: number) {
  return Math.min(
    1,
    Math.max(0, 0.65 + 0.85 * Math.cos((t / 3600 - 0.12) * Math.PI * 2)),
  );
}
export function lightCycle(
  sun: T.DirectionalLight,
  hemi: T.HemisphereLight,
  day: number,
) {
  sun.intensity = 0.47 + day * 1.72;
  hemi.intensity = 0.98 + day * 0.65;
  hemi.color.setRGB(0.32 + 0.68 * day, 0.46 + 0.5 * day, 1);
  hemi.groundColor.setRGB(
    0.15 + 0.81 * day,
    0.17 + 0.29 * day,
    0.53 - 0.29 * day,
  );
  sun.color.setRGB(
    0.47 + 0.53 * day,
    0.49 + 0.42 * day,
    0.98 - 0.53 * Math.sin(day * 3.14) - 0.26 * day,
  );
}
