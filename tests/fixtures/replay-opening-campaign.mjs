import { cast, request, tick } from "../../src/sim.ts";
import { advance, orders } from "../../src/realm.ts";
import { takeOrder } from "../../src/turning-point.ts";
import { foundingCrewCampaign } from "./founding-crew-campaign.mjs";

// Earn a normal title from the real first departure, with ordinary aid later.
export function replayOpeningWinner(seed) {
  const { town, destination } = foundingCrewCampaign(seed);
  const r = town.realm;
  const take = (id, key) => {
    const action = orders(town, id).find(entry => entry.id === key && !entry.reason);
    if (!action) return false;
    action.execute();
    return true;
  };
  takeOrder(town, destination.id, "settle");
  for (let n = 0; n < 20000 && !r.victories.length; n++) {
    if (town.t % 10 === 0) {
      const wish = request(town);
      if (wish && !wish.pending && [0, 2, 3].includes(wish.i)) {
        const builder = wish.i === 3 ? town.people.find(p => p.job === "Construit") : null;
        cast(town, wish.i, wish.target ?? builder ?? { x: 0, z: 0 });
      }
      if (!r.ships.some(f => f.god === 0 && f.mission === "explore"))
        r.lands.filter(l => !l.known)
          .sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z) || a.id - b.id)
          .some(l => take(l.id, "explore"));
      if (town.level >= 4 && town.food >= 2 * town.people.length + 14)
        r.lands.filter(l => l.owner > 0 && l.known)
          .sort((a, b) => b.pop * (1 - b.faith / 100) - a.pop * (1 - a.faith / 100) || a.id - b.id)
          .some(l => take(l.id, "aid") || (town.level >= 5 && take(l.id, "pact")));
    }
    tick(town);
    advance(town);
  }
  return town;
}
