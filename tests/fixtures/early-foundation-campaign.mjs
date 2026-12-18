import { advance, orders, realm } from "../../src/realm.ts";
import {
  cast,
  chooseVillagePlan,
  create,
  request,
  tick,
} from "../../src/sim.ts";

// Native snapshots with 12 real residents and no artificial stock.
export function earlyFoundationCampaign(seed, plan) {
  const town = create(seed);
  for (let i = 0; i < 3200; i++) {
    if (i === 50) cast(town, 1, { x: 2, z: 0 });
    if (i === 180) chooseVillagePlan(town, plan);
    if (i % 10 === 0) {
      const wish = request(town);
      if (wish?.i === 0 || wish?.i === 2)
        cast(town, wish.i, wish.target ?? { x: 0, z: 0 });
      const r = town.realm;
      if (r && !r.ships.some((f) => f.god === 0 && f.mission === "explore")) {
        const targets = r.lands
          .filter((l) => !l.known)
          .sort(
            (a, b) =>
              Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z) || a.id - b.id,
          );
        for (const target of targets) {
          const command = orders(town, target.id).find(
            (o) => o.id === "explore" && !o.reason,
          );
          if (command) {
            command.execute();
            break;
          }
        }
      }
    }
    tick(town);
    if (town.level >= 3 && !town.realm) realm(town);
    if (town.realm) advance(town);
    const island = town.realm?.lands.find(
      (l) =>
        l.id &&
        l.known &&
        l.owner === -1 &&
        orders(town, l.id).some((o) => o.id === "settle" && !o.reason),
    );
    // Give a real phone time to open the map without the next automated house
    // consuming the marginal 9 wood/4 stone. These stocks are earned in-game.
    if (
      town.level === 3 &&
      island &&
      town.wood >= 29 &&
      town.stone >= 12 &&
      town.food >= 34
    )
      return { town, island: island.id };
  }
  throw new Error("Aucun départ naturel au niveau 3 pour " + seed);
}
