import { create, type State } from "./sim.ts";

export type AscensionMap = "same" | "new";

/** Only construct the replacement once a player has confirmed the chosen map. */
export function nextAscension(
  current: State,
  map: AscensionMap,
  randomSeed: () => number,
): State {
  const drawn = map === "same" ? current.seed : randomSeed();
  const seed =
    map === "new" && drawn === current.seed ? (drawn + 1) >>> 0 : drawn;
  const next = create(seed);
  next.legacy = (current.legacy ?? 0) + 1;
  return next;
}
