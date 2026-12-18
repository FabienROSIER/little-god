import { markRealmRehearsal, order, orders, type FoundingCrew } from "./realm.ts";
import { canWriteCampaign, decodeCampaignSnapshot } from "./save.ts";
import type { State } from "./sim.ts";

export type TurningPoint = Readonly<{
  version: 1;
  island: number;
  snapshot: Omit<State, "turningPoint">;
}>;
const maxSnapshotBytes = 192 * 1024;
const fits = (value: string) =>
  value.length <= maxSnapshotBytes &&
  new TextEncoder().encode(value).length <= maxSnapshotBytes;

// The main save contains the public choice and its optional checkpoint in
// one atomic write. The snapshot is taken before the five people leave.
export function takeOrder(s: State, island: number, key: string, founders?: FoundingCrew) {
  const r = s.realm;
  if (
    !canWriteCampaign() ||
    !r ||
    key !== "settle" ||
    s.turningPoint ||
    r.victories.length ||
    r.lands.some((port) => port.id && port.owner === 0) ||
    r.ships.some((fleet) => fleet.god === 0 && fleet.mission === "colonize")
  )
    return order(s, island, key, founders);
  const action = orders(s, island, founders).find((entry) => entry.id === key);
  if (!action || action.reason) return order(s, island, key, founders);
  const snapshot = JSON.stringify(s);
  const result = action.execute();
  const fleet = r.ships.at(-1);
  if (
    fits(snapshot) &&
    fleet?.mission === "colonize" &&
    fleet.god === 0 &&
    fleet.to === island &&
    fleet.founders?.length === 5
  )
    s.turningPoint = { version: 1, island, snapshot: JSON.parse(snapshot) };
  return result;
}

export function replayPoint(s: State) {
  const point = s.turningPoint;
  const originalTitle = s.realm?.victories[0];
  if (
    !originalTitle ||
    point?.version !== 1 ||
    !Number.isSafeInteger(point.island) ||
    point.island < 1 ||
    !point.snapshot ||
    typeof point.snapshot !== "object" ||
    "turningPoint" in point.snapshot
  )
    return null;
  const raw = JSON.stringify(point.snapshot);
  if (!fits(raw)) return null;
  const state = decodeCampaignSnapshot(raw);
  if (
    !state?.realm ||
    state.turningPoint !== undefined ||
    state.seed !== s.seed ||
    state.t > s.t ||
    (state.legacy ?? 0) !== (s.legacy ?? 0) ||
    state.realm.victories.length ||
    state.realm.lands.some((port) => port.id && port.owner === 0)
  )
    return null;
  const land = state.realm.lands[point.island];
  if (!land?.known || land.owner !== -1) return null;
  if (orders(state, land.id).find((o) => o.id === "settle")?.reason !== "")
    return null;
  markRealmRehearsal(state);
  return { island: land.id, name: land.name, originalTitle, state };
}
