export const SITE_AREA = 3.3;
export const METEOR_AREA = 2.45;
export const LIGHTNING_AREA = 1.55;
export const PEOPLE_AREA = 4;

/** The primary local effect, not an outline of global or secondary effects. */
export function impactRadius(power: number) {
  switch (power) {
    case 0:
      return SITE_AREA;
    case 3:
      return PEOPLE_AREA;
    case 4:
      return LIGHTNING_AREA;
    case 5:
      return METEOR_AREA;
    default:
      return undefined;
  }
}
