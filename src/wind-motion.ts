export const WIND_CUE_LIFE = 1.68;
type Stroke = Readonly<{
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  wide: number;
}>;
const arrows: readonly Stroke[] = [0.22, 1.02].flatMap((x1) =>
  [-1, 1].map((side) => ({
    x0: x1 - 0.44,
    z0: side * 0.34,
    x1,
    z1: 0,
    wide: 0.105,
  })),
);

/** Ground-relative arrows: the simulation drives nearby embers toward +X.
 * This shows the direction, never a radius or a guaranteed destination. */
export function windStrokes(age: number, reduced: boolean): readonly Stroke[] {
  if (age >= WIND_CUE_LIFE) return [];
  if (reduced || age >= 0.95) return arrows;
  const u = Math.max(0, Math.min(1, (age - 0.04) / 0.91));
  const size = Math.min(1, (1 - u) * 2.8);
  const x = -1.67 + 2.45 * u;
  return [
    ...arrows,
    ...[-1, 0, 1].map((side) => {
      const z = side * 0.61,
        x0 = x - Math.abs(side) * 0.43;
      return {
        x0,
        z0: z,
        x1: x0 + 0.07 + 0.86 * size,
        z1: z + side * 0.11,
        wide: 0.075 * size,
      };
    }),
  ];
}
