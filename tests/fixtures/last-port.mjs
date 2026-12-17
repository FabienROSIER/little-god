import {
  cast,
  chooseVillagePlan,
  create,
  request,
  tick,
} from "../../src/sim.ts";
import { advance, orders, realm } from "../../src/realm.ts";

// Real seed 1: discover the chart early, found Miel, then persuade Cendre to join.
export function lastKnownPortCampaign() {
  const s = create(1);
  function act(id, key) {
    const action = orders(s, id).find((o) => o.id === key && !o.reason);
    if (!action) return false;
    action.execute();
    return true;
  }
  function scout(r) {
    if (r.ships.some((f) => f.god === 0 && f.mission === "explore"))
      return false;
    return r.lands
      .filter((l) => !l.known)
      .sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))
      .some((l) => act(l.id, "explore"));
  }
  for (let i = 0; i < 30000; i++) {
    if (i === 50) cast(s, 1, { x: 2, z: 0 });
    if (i === 180) chooseVillagePlan(s, "harbor");
    if (s.level >= 3 && !s.realm) realm(s);
    if (i % 10 === 0) {
      const wish = request(s);
      const crisis =
        (wish?.i === 0 || wish?.i === 2) &&
        cast(s, wish.i, wish.target ?? { x: 0, z: 0 });
      const r = s.realm;
      if (r && !crisis) {
        if (r.lands[1].owner < 0) act(1, "settle");
        else if (r.lands[1].owner === 0 && !r.lands[1].route) act(1, "route");
        else if (!(r.time > 500 && r.time % 200 === 0 && scout(r))) {
          if (s.level === 5 && r.lands[3].owner > 0) {
            if (r.lands[3].faith < 100) act(3, "aid");
            else act(3, "unite");
          }
        }
        if (
          s.level === 5 &&
          r.lands.filter((l) => l.id && l.owner === 0).length === 2
        )
          return s;
      }
    }
    tick(s);
    advance(s);
  }
  throw new Error("La deuxième possession n’a jamais été atteinte.");
}
