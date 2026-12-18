export type RainSample = { x: number; z: number; ground: number };

/** A sparse, still view of the same shower, in its actual footprint. */
export function stillRain(points: readonly RainSample[]) {
  const count = Math.min(points.length, 22);
  return Array.from({ length: count }, (_, i) => {
    const { x, z, ground } =
      points[Math.floor(((i + 0.5) * points.length) / count)];
    const tier = ((i * 11) % 23) / 22;
    return { x, z, y: ground + 0.68 + tier * 3.1 };
  });
}
