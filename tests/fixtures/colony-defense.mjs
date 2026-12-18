import {
  cast,
  chooseVillagePlan,
  create,
  request,
  tick,
} from "../../src/sim.ts";
import { advance, orders, realm } from "../../src/realm.ts";

export const raidOnFirstColony = (s) =>
  s.realm?.ships.find((f) => f.mission === "raid" && f.to === 1);

// A real campaign: grow, build the port, found the colony and open its route.
export function firstColonyRaid(seed = 1) {
  const s = create(seed);
  let settled = false;
  for (let i = 0; i < 22000; i++) {
    if (i === 50) cast(s, 1, { x: 2, z: 0 });
    if (i === 180) chooseVillagePlan(s, "harbor");
    const wish = request(s);
    if (wish?.i === 0) cast(s, 0, wish.target ?? { x: 0, z: 0 });
    if (s.level >= 3 && !s.realm) realm(s);
    const island = s.realm?.lands[1];
    if (island && s.level >= 4 && !settled) {
      const founding = orders(s, 1).find((o) => o.id === "settle");
      if (founding && !founding.reason) {
        founding.execute();
        settled = true;
      }
    }
    if (island?.owner === 0) {
      if (!island.route) {
        const route = orders(s, 1).find((o) => o.id === "route");
        if (route && !route.reason) route.execute();
      }
      if (raidOnFirstColony(s)) return s;
    }
    tick(s);
    advance(s);
  }
  throw new Error("Premier raid introuvable pour la graine " + seed);
}
