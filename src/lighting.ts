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
  villageNight = false,
) {
  // Overhead light keeps the roofs warm; the sea colours the shaded faces.
  // Reuse the two lights on both scales rather than adding post-processing.
  const dusk = Math.sin(day * Math.PI);
  // A small bounce from soil and pale walls keeps silhouettes readable.
  // Limit it to the deepest part of the village night; preserve the firelit focal point.
  const bounce = villageNight ? Math.max(0, 1 - day / 0.55) ** 2 : 0;
  sun.intensity = 0.48 + day * 1.78;
  hemi.intensity = 1.02 + day * 0.46 + 0.36 * bounce;
  hemi.color.setRGB(
    0.34 + 0.57 * day + 0.12 * bounce,
    0.47 + 0.46 * day + 0.085 * bounce,
    1,
  );
  hemi.groundColor.setRGB(
    0.15 + 0.43 * day + 0.16 * bounce,
    0.18 + 0.43 * day + 0.12 * bounce,
    0.47 + 0.14 * day,
  );
  sun.color.setRGB(
    0.47 + 0.53 * day + 0.1 * dusk * (1 - day),
    0.52 + 0.42 * day - 0.09 * dusk,
    0.96 - 0.39 * dusk - 0.23 * day,
  );
}
