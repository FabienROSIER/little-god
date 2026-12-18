import {
  create,
  chooseVillagePlan,
  request,
  cast,
  tick,
} from "../../src/sim.ts";
import { advance, order, realm } from "../../src/realm.ts";

export function nativeCinderPort(seed, excluded) {
  const s = create(seed);
  for (let i = 0; i < 10_000; i++) {
    if (i === 50) cast(s, 1, { x: 2, z: 0 });
    if (i === 180) chooseVillagePlan(s, "harbor");
    if (i % 10 === 0) {
      const w = request(s);
      if (w?.i === 0 || w?.i === 2) cast(s, w.i, w.target ?? { x: 0, z: 0 });
    }
    if (s.level >= 3 && !s.realm) realm(s);
    const r = s.realm;
    if (
      r &&
      i % 10 === 0 &&
      !r.ships.some((f) => f.god === 0 && f.mission === "explore")
    ) {
      const target = r.lands
        .filter((l) => !l.known)
        .sort((a, b) =>
          a.id === excluded ? -1 : b.id === excluded ? 1 : a.id - b.id,
        )[0];
      if (target) order(s, target.id, "explore");
    }
    tick(s);
    advance(s);
    const c = r?.lands.find((l) => l.kind === 5);
    if (c?.known && c.owner >= 0) return [s, c];
  }
  throw Error("Cendre habitée non reconnue dans le scénario");
}
