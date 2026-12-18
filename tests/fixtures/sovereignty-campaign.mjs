import assert from "node:assert/strict";
import {
  tick,
  cast,
  request,
  chooseVillagePlan,
  create,
} from "../../src/sim.ts";
import {
  advance,
  realm,
  orders,
  resistance,
  defense,
} from "../../src/realm.ts";
import { nextAscension } from "../../src/ascension.ts";

// A real Ascension: answer prayers, found Ocre, pay for both forts, and await
// the exact hostile fleet. No extra resources, levels, ships or guards.
export function charterCampaign() {
  const s = nextAscension(create(100), "new", () => 17);
  const get = (id, key) => orders(s, id).find((x) => x.id === key && !x.reason);
  const act = (id, key) => {
    const action = get(id, key);
    if (!action) return false;
    action.execute();
    return true;
  };
  const pray = () => {
    const n = request(s);
    return (
      (n?.i === 0 || n?.i === 2) && cast(s, n.i, n.target ?? { x: 0, z: 0 })
    );
  };
  const recon = (r) =>
    !r.ships.some((f) => f.god === 0 && f.mission === "explore") &&
    r.lands
      .filter((l) => !l.known)
      .sort(
        (a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z) || a.id - b.id,
      )
      .some((l) => act(l.id, "explore"));
  const offer = (r) => {
    const active = new Set(
      r.lands.filter((l) => l.owner > 0).map((l) => l.owner),
    );
    const ls = r.lands
      .filter((l) => l.known && l.owner > 0 && !r.pacts.includes(l.owner))
      .sort((a, b) => b.faith - a.faith || a.id - b.id);
    const able = ls.filter((l) =>
      [...active].some((g) => g !== l.owner && !r.pacts.includes(g)),
    );
    if (s.level >= 5 && able.some((l) => act(l.id, "pact"))) return true;
    const port = ls.find((l) => l.faith < 100);
    return !!port && (act(port.id, "convert") || act(port.id, "aid"));
  };
  for (let i = 0; i < 22000; i++) {
    if (i === 50) cast(s, 1, { x: 2, z: 0 });
    if (i === 180) chooseVillagePlan(s, "harbor");
    if (s.level >= 3 && !s.realm) realm(s);
    if (i % 10 === 0 && !pray() && s.realm) {
      const r = s.realm;
      const fleet = r.ships.find(
        (f) =>
          f.mission === "raid" &&
          r.lands[f.to].owner === 0 &&
          !resistance(r.lands[f.to], r, f).repelled,
      );
      let acted =
        !!fleet &&
        ["shield", "avatar", "defend", "grace", "twister"].some((key) =>
          act(fleet.to, key),
        );
      if (
        !acted &&
        s.level >= 4 &&
        !r.lands.some((l) => l.id && l.owner === 0) &&
        !r.ships.some((f) => f.god === 0 && f.mission === "colonize")
      ) {
        acted = r.lands
          .filter((l) => l.id && l.known && l.owner < 0)
          .some((l) => act(l.id, "settle"));
      }
      if (!acted)
        acted = r.lands
          .filter((l) => l.id && l.owner === 0 && l.fort < 2)
          .some((l) => act(l.id, "build"));
      if (!acted) acted = recon(r);
      if (!acted) offer(r);
    }
    tick(s);
    advance(s);
    if (s.level < 5 || !s.realm) continue;
    const r = s.realm,
      port = r.lands[1];
    const f = r.ships.find(
      (entry) =>
        entry.mission === "raid" &&
        entry.god === 3 &&
        entry.to === port.id &&
        entry.start === r.time,
    );
    if (
      f &&
      port.owner === 0 &&
      port.fort === 2 &&
      get(port.id, "defend") &&
      !r.lands.some((l) => l.owner === 1)
    ) {
      assert.deepEqual(
        [s.t, port.name, port.pop, f.strength, defense(port, r)],
        [10780, "Ocre", 28, 46, 43],
      );
      return s;
    }
  }
  throw Error("No suitable raid in the natural Ocre campaign.");
}
