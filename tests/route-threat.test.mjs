import test from "node:test";
import a from "node:assert/strict";
import * as rules from "../src/realm.ts";
import { approachRoute, pulse } from "./fixtures/route-threat.mjs";
test("la vraie route Sylve à risque a son fret et un coût inchangés, Azur non menacée", () => {
  const { s, port, fleet, safe } = approachRoute(36);
  const r = s.realm;
  a.equal(port.name, "Sylve");
  const raw = JSON.stringify(s);
  a.deepEqual(rules.routeOpeningRisk(r, port, fleet), {
    cargo: "12 bois et 3 or",
    atRisk: true,
  });
  a.equal(rules.routeOpeningRisk(r, safe, fleet), undefined);
  a.equal(JSON.stringify(s), raw);
  const before = [s.wood, r.gold];
  const cmd = rules
    .orders(s, port.id)
    .find((o) => o.id === "route" && !o.reason);
  a.equal(cmd.cost, "14 bois · 8 or");
  cmd.execute();
  a.deepEqual([s.wood, r.gold], [before[0] - 14, before[1] - 8]);
  const receipts = [];
  for (let i = 0; i < 600; i++)
    pulse(s, (x) => {
      if (x.from === port.id) receipts.push(x);
    });
  a.equal(port.route, false);
  a.equal(receipts[0].wood, 12);
  a.equal(receipts[0].gold, 3);
  a.equal(receipts.length, 1);
});
test("un vrai raid défavorable à l’assaillant garde le fret sans alerte ; brouillard muet", () => {
  const { s, port, fleet } = approachRoute(5);
  a.equal(rules.resistance(port, s.realm, fleet).repelled, true);
  a.deepEqual(rules.routeOpeningRisk(s.realm, port, fleet), {
    cargo: rules.cargo[port.kind],
    atRisk: false,
  });
  port.known = false;
  a.equal(rules.routeOpeningRisk(s.realm, port, fleet), undefined);
});
