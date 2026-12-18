import type { State } from "./sim.ts";
import { height, type Point } from "./world.ts";

export const cameraLead = 0.064;
export type ConstructionCamera = Point & { tilt: number };

export function constructionCamera(
  s: State,
  site: Point,
  azimuth: number,
  span: number,
  tilt: number,
): ConstructionCamera {
  const sin = Math.sin(azimuth),
    cos = Math.cos(azimuth);
  const aimY = height(s.seed, site.x, site.z) + 0.28;
  const raised = 1.12;
  const slope = Math.tan(tilt);
  const foregroundTree = tilt < raised && s.sites.some((tree) => {
    if (tree.kind !== "Arbre" || tree.stock < 1 || tree.built <= 0) return false;
    const dx = tree.x - site.x,
      dz = tree.z - site.z,
      inFront = dx * sin + dz * cos;
    if (inFront < 0.35 || inFront > 3.2 || Math.abs(dx * cos - dz * sin) > 1.28)
      return false;
    // Approximate only foreground crowns. Keep the existing oblique view when
    // no harvestable tree crosses the line to the construction site.
    return aimY + inFront * slope < height(s.seed, tree.x, tree.z) + 2.2 * tree.built;
  });
  const pitch = foregroundTree ? raised : tilt;
  const shift = span * cameraLead + aimY / Math.tan(pitch);
  return {
    x: Math.max(-9, Math.min(9, site.x - sin * shift)),
    z: Math.max(-8, Math.min(8, site.z - cos * shift)),
    tilt: pitch,
  };
}
