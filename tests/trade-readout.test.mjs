import assert from "node:assert/strict";
import test from "node:test";
import { generate } from "../src/realm.ts";
import { tradeReadout } from "../src/trade-readout.ts";

function fleet(from, end, extra = {}) {
  return {
    from,
    to: 0,
    god: 0,
    mission: "trade",
    start: 0,
    arrival: end,
    end,
    strength: 0,
    boost: 0,
    ...extra,
  };
}

test("un potentiel de commerce n’a ni cadence ni ETA, et la brume reste muette", () => {
  const r = generate(42);
  const sylve = r.lands[5];
  sylve.known = true;
  sylve.route = false;
  assert.equal(
    tradeReadout(r, sylve.id),
    "Sans route · Caisse possible : 12 bois et 3 or",
  );
  assert.equal(tradeReadout(r, 8), undefined);
  assert.equal(tradeReadout(r), undefined);
});

test("une route sans caisse normale réellement partie n’annonce pas d’arrivée", () => {
  const r = generate(42);
  const sylve = r.lands[5];
  Object.assign(sylve, { known: true, owner: 0, route: true });
  r.time = 40;
  r.ships = [
    fleet(sylve.id, 80, { welcomeCargo: true }),
    fleet(sylve.id, 80, { start: 55 }),
    fleet(sylve.id, 80, { to: 1 }),
    fleet(sylve.id, 80, { mission: "resupply" }),
    fleet(sylve.id, 40),
  ];
  assert.equal(
    tradeReadout(r, sylve.id),
    "Route ouverte · En attente de départ",
  );
  assert.equal(tradeReadout(r), undefined);
});

test("la capitale annonce la première vraie caisse connue, au tick de réception", () => {
  const r = generate(42);
  const sylve = r.lands[5];
  Object.assign(sylve, { known: true, owner: 0, route: true, workshop: true });
  Object.assign(r.lands[1], { known: true, owner: 1, route: true });
  Object.assign(r.lands[8], { known: false, owner: 0, route: true });
  Object.assign(r.lands[2], { known: true, owner: 2, route: true });
  r.pacts = [1];
  r.time = 83;
  r.ships = [
    fleet(8, 84),
    fleet(2, 84, { god: 2 }),
    fleet(1, 150, { god: 1 }),
    fleet(5, 85),
  ];
  const before = JSON.stringify(r);
  assert.equal(tradeReadout(r), "Sylve · 12 bois et 3 or de base · dans 1 s");
  assert.equal(
    tradeReadout(r, 5),
    "Prochaine caisse · 12 bois et 3 or de base · dans 1 s",
  );
  assert.equal(
    tradeReadout(r, 1),
    "Prochaine caisse · 16 vivres et 3 or · dans 7 s",
  );
  assert.equal(JSON.stringify(r), before);
});

test("avant village 5, le commerce d’un rival connu n’est ni immédiat ni une caisse de bienvenue", () => {
  const r = generate(1);
  const cendre = r.lands[3], azur = r.lands[5];
  assert.equal(cendre.known && azur.known, true);
  assert.match(tradeReadout(r, cendre.id, 3), /^Route possible après alliance \(village 5\) : 6 pierres et 4 or/);
  assert.match(tradeReadout(r, azur.id, 4), /^Route possible après alliance \(village 5\) : 8 or/);
  assert.match(tradeReadout(r, azur.id, 4), /Si un rival prend le port, ton influence retombe à 15 %/);
  assert.equal(tradeReadout(r, azur.id, 5), "Sans route · Caisse possible : 8 or");
  assert.doesNotMatch(tradeReadout(r, cendre.id, 3), /dans \d+ s|bienvenue/);
  assert.equal(tradeReadout(r, 8, 3), undefined);
  r.pacts.push(azur.owner);
  assert.equal(tradeReadout(r, azur.id, 3), "Sans route · Caisse possible : 8 or");
  cendre.owner = 0;
  assert.equal(tradeReadout(r, cendre.id, 3), "Sans route · Caisse possible : 6 pierres et 4 or");
});
