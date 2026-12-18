import {
  cast,
  chooseVillagePlan,
  create,
  request,
  tick,
} from "../../src/sim.ts";
import { advance, orders, realm } from "../../src/realm.ts";

// Real campaign, no written-in victory or granted stock; the two branches use the same save.
export function commerceVictory() {
  const s = create(100);
  function act(id, key) {
    const action = orders(s, id).find((o) => o.id === key && !o.reason);
    if (!action) return false;
    action.execute();
    return true;
  }
  function pursue(r) {
    if (r.lands[1].owner < 0) return act(1, "settle");
    if (r.lands[1].owner === 0 && !r.lands[1].route) return act(1, "route");
    if (s.level < 5) return;
    if (r.lands[3].owner > 0) {
      return act(3, "unite") || act(3, "aid");
    }
    if (r.lands.filter((l) => l.route).length >= 5) return;
    if (r.lands.some((l) => l.id && l.known && !l.route && act(l.id, "route")))
      return;
    if (r.pacts.length) {
      if (!r.ships.some((f) => f.god === 0 && f.mission === "explore")) {
        r.lands
          .filter((l) => !l.known)
          .sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))
          .some((l) => act(l.id, "explore"));
      }
      return;
    }
    const donor = r.lands
      .filter((l) => l.known && l.owner > 0)
      .sort((a, b) => b.faith - a.faith)[0];
    if (!donor) return;
    if (act(donor.id, "pact")) return;
    if (donor.faith + 25 < 50 && act(donor.id, "convert")) return;
    act(donor.id, "aid");
  }
  for (let i = 0; i < 30_000; i++) {
    if (i === 50) cast(s, 1, { x: 2, z: 0 });
    if (i === 180) chooseVillagePlan(s, "harbor");
    if (s.level >= 3 && !s.realm) realm(s);
    if (i % 10 === 0) {
      const need = request(s);
      if (!(
        (need?.i === 0 || need?.i === 2) &&
        cast(s, need.i, need.target ?? { x: 0, z: 0 })
      )) {
        if (s.realm) pursue(s.realm);
      }
    }
    tick(s);
    advance(s);
    if (s.realm?.victories.includes("Commerce")) return s;
  }
  throw new Error("Victoire Commerce non atteinte en 3000 secondes de jeu.");
}
