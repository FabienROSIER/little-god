import {
  cast,
  create,
  request,
  tick,
  chooseVillagePlan,
} from "../../src/sim.ts";
import { advance, realm, orders, order } from "../../src/realm.ts";
export const act = (s, id, key) =>
  orders(s, id).some((o) => o.id === key && !o.reason) && order(s, id, key);
export function pulse(s, receipt) {
  const q = request(s);
  if (s.t % 10 === 0 && q && (q.i === 0 || q.i === 2))
    cast(s, q.i, q.target ?? { x: 0, z: 0 });
  tick(s);
  advance(s, receipt);
}
export function approachRoute(seed) {
  const s = create(seed);
  let scouts = 0,
    founded;
  for (let i = 0; i < 18000; i++) {
    if (i === 50) cast(s, 1, { x: 2, z: 0 });
    if (i === 180) chooseVillagePlan(s, "harbor");
    if (s.level >= 3) {
      const r = realm(s);
      if (
        i % 10 === 0 &&
        scouts < 2 &&
        !r.ships.some((f) => f.god === 0 && f.mission === "explore")
      ) {
        const unknown = r.lands
          .filter((l) => !l.known)
          .sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0];
        if (unknown && act(s, unknown.id, "explore")) scouts++;
      }
      const free = r.lands
        .filter((l) => l.known && l.owner === -1)
        .sort(
          (a, b) =>
            Number(b.id === r.landingPriority?.land) -
            Number(a.id === r.landingPriority?.land),
        )[0];
      if (s.level >= 4 && free && !founded && act(s, free.id, "settle"))
        founded = free.id;
      if (founded && r.lands[founded].owner === 0 && !r.lands[founded].route)
        act(s, founded, "route");
      if (s.level === 5) {
        const fleet = r.ships.find(
          (f) =>
            f.mission === "raid" &&
            r.lands[f.to].known &&
            r.lands[f.from].known,
        );
        if (!fleet) throw Error("Raid connu non atteint.");
        const port = r.lands[fleet.to],
          attack = r.lands[fleet.from];
        for (const l of [port, attack]) {
          while (l.faith < 50 && act(s, l.id, "aid")) {}
          act(s, l.id, "pact");
        }
        return {
          s,
          port,
          fleet,
          safe: r.lands.find(
            (l) =>
              l.name === "Azur" && l.known && l.owner > 0 && l.id !== port.id,
          ),
        };
      }
    }
    pulse(s);
  }
  throw Error("Niveau 5 non atteint.");
}
