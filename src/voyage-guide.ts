import type { ExplorationDiscovery, Fleet, Realm } from "./realm.ts";

export const UNKNOWN_VOYAGE = "Expédition en mer · Île voilée";

// The realm settles civil voyages on its next whole second. Armies enter
// combat on the exact landing tick instead.
function arrivalTick(f: Fleet) {
  const landing =
    f.mission === "attack" ||
    (f.mission === "support" && f.detachment && !f.detachment.returning);
  return landing ? f.arrival : Math.ceil(f.arrival / 10) * 10;
}

/** Orders the player launched, not the rival fleets or the automatic trade. */
export function playerCrossing(f: Fleet, time: number) {
  const ours =
    f.mission === "support"
      ? !!f.detachment
      : f.god === 0 &&
        (f.mission === "explore" ||
          f.mission === "colonize" ||
          f.mission === "attack" ||
          f.mission === "resupply");
  return ours && f.start <= time && time < arrivalTick(f);
}

export const verdictTick = (f: Fleet) => Math.ceil(f.end / 10) * 10;

/** An actual player army ashore, before the result is resolved. */
export function activeOffensive(f: Fleet, time: number) {
  return (
    f.god === 0 &&
    f.mission === "attack" &&
    f.arrival <= time &&
    time < verdictTick(f)
  );
}

export function voyageSeconds(f: Fleet, time: number) {
  return Math.max(0, Math.ceil((arrivalTick(f) - time) / 10));
}

/** Older saves could reveal a hidden island in the action history. */
export function publicRealmEntry(r: Realm, entry = "") {
  return r.lands.some((l) => !l.known && entry === "Explorer · " + l.name)
    ? UNKNOWN_VOYAGE
    : entry;
}

/** Replace the four wake dots with the same four longitudinal guide pieces. */
export function voyageDashes(start: number, end: number, progress: number) {
  const distance = end - start;
  if (distance <= 0.16) return [];
  return Array.from({ length: 4 }, (_, i) => {
    const u = (i + 0.5) / 4;
    return {
      offset: start + distance * u,
      length: Math.min(1.7, distance * 0.19),
      passed: u <= progress,
    };
  });
}


/** Override the passive journal or the departure this discovery actually completed. */
export function discoveryAnnouncement(
  discovery: ExplorationDiscovery,
  priority: boolean,
  order: { key: string; island: number } | undefined,
) {
  if (
    !priority &&
    (!order || (order.key === "explore" && order.island === discovery.id))
  )
    return discovery.entry;
}
