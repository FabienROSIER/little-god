import {
  create,
  cast,
  chooseVillagePlan,
  request,
  tick,
} from "../../src/sim.ts";
import { advance, orders, realm } from "../../src/realm.ts";

// No injected money, factions or clocks: found a colony, scout every shore,
// then seek two pacts with the surviving divinities, the single-port god last.
export function lastPactChoice(seed = 36) {
  const s = create(seed);
  const act = (id, key) => {
    const item = orders(s, id).find((a) => a.id === key && !a.reason);
    if (!item) return false;
    item.execute();
    return true;
  };
  let founders = false,
    landed = -1;
  for (let i = 0; i < 25000; i++) {
    if (s.realm && s.level >= 4 && !founders && s.t % 10 === 0)
      founders = act(1, "settle");
    if (landed >= 0 && (s.t - landed) % 10 === 0) {
      const r = s.realm;
      if (!r.ships.some((f) => f.mission === "explore" && f.god === 0)) {
        const [fog] = r.lands
          .filter((l) => !l.known)
          .sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z));
        if (fog) act(fog.id, "explore");
      }
      if (s.level === 5 && r.lands.every((l) => l.known)) {
        const ports = r.lands.filter((l) => l.owner > 0);
        const living = new Set(ports.map((l) => l.owner));
        if (living.size < 2) throw new Error("Plus qu’une divinité étrangère.");
        if (living.size === 2) {
          const single = ports.find(
            (l) =>
              !r.pacts.includes(l.owner) &&
              ports.filter((x) => x.owner === l.owner).length === 1,
          );
          if (single) {
            const [other] = ports
              .filter((l) => l.owner !== single.owner)
              .sort((a, b) => b.faith - a.faith);
            if (!r.pacts.includes(other.owner)) {
              if (!act(other.id, "pact")) act(other.id, "aid");
            } else if (single.faith < 100) act(single.id, "aid");
            else {
              const available = orders(s, single.id)
                .filter((a) => !a.reason)
                .map((a) => a.id);
              if (
                available.includes("pact") &&
                available.includes("unite") &&
                !r.ships.some(
                  (f) =>
                    (f.mission === "attack" || f.mission === "raid") &&
                    f.to === single.id,
                )
              )
                return { s, id: single.id };
            }
          }
        }
      }
    }
    if (s.t === 50) cast(s, 1, { x: 2, z: 0 });
    if (s.t === 180) chooseVillagePlan(s, "harbor");
    if (s.t % 10 === 0) {
      const w = request(s);
      if (w && (w.i === 0 || w.i === 2))
        cast(s, w.i, w.target ?? { x: 0, z: 0 });
    }
    if (s.level >= 3 && !s.realm) realm(s);
    tick(s);
    advance(s);
    if (landed < 0 && s.realm?.lands[1].owner === 0) landed = s.t;
  }
  throw new Error("Choix de pacte introuvable pour la graine " + seed);
}
