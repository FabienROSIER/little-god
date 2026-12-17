import test from "node:test";
import assert from "node:assert/strict";
import { advance, order, orders, realm } from "../src/realm.ts";
import { create } from "../src/sim.ts";
import { load, save } from "../src/save.ts";
function setup(seed = 35) {
  const s = create(seed);
  Object.assign(s, { level: 3, wood: 12, stone: 3, food: 53 });
  const r = realm(s);
  r.time = 17;
  r.next = 99999;
  r.lands[5].faith = 35;
  return s;
}
const manifest = (s) => s.realm.ships.filter((f) => f.welcomeCargo === true);
const quote = (s, id) => orders(s, id).find((o) => o.id === "aid-welcome");
const stock = (s) => [s.wood, s.stone, s.food, s.realm.gold];
function go(s, n) {
  for (let i = 0; i < n; i++) advance(s);
}
test("Bienvenue : devis sans paiement ni navire à la consultation", () => {
  const s = setup();
  const original = JSON.stringify(s);
  assert.equal(quote(s, 3)?.cost, "14 vivres · 5 or");
  assert.match(quote(s, 3).detail, /\+4 bois, \+2 pierres dans \d+ s/);
  assert.equal(JSON.stringify(s), original);
  s.food = 13;
  assert.equal(order(s, 3, "aid-welcome"), "Manque de vivres");
  assert.equal(s.realm.lands[3].faith, 35);
  assert.equal(manifest(s).length, 0);
});
test("Bienvenue : trajet repris en mer et un seul paiement à l’arrivée", () => {
  try {
    for (const seed of [35, 42, 99]) {
      const s = setup(seed);
      assert.ok(quote(s, 5));
      assert.match(order(s, 3, "aid-welcome"), /Caisse de bienvenue.*en mer/);
      const [ship] = manifest(s);
      assert.deepEqual([ship.from, ship.to, ship.mission], [3, 0, "trade"]);
      assert.ok(ship.arrival - ship.start >= 80);
      assert.equal(s.realm.lands[3].faith, 60);
      assert.deepEqual(stock(s), [12, 3, 39, 35]);
      assert.equal(order(s, 5, "aid-welcome"), "Action indisponible");
      go(s, 37);
      let data = "";
      globalThis.localStorage = {
        getItem: () => data,
        setItem: (_, v) => {
          data = v;
        },
      };
      save(s);
      const resumed = load();
      assert.equal(resumed.realm.time, s.realm.time);
      assert.deepEqual(manifest(resumed), [ship]);
      go(resumed, Math.ceil(ship.end / 10) * 10 - resumed.realm.time - 1);
      assert.deepEqual(stock(resumed), [12, 3, 39, 35]);
      resumed.realm.ships.push({ ...ship });
      resumed.level = 4;
      go(resumed, 1);
      assert.deepEqual(stock(resumed), [16, 5, 39, 35]);
      assert.equal(resumed.realm.welcomeCrate, "delivered");
      assert.equal(resumed.realm.earned, 0);
      assert.deepEqual(resumed.realm.pacts, []);
      assert.deepEqual(resumed.realm.victories, []);
      assert.ok(resumed.realm.lands.every((l) => !l.route));
      assert.match(
        resumed.log[0],
        /Caisse de bienvenue.*\+4 bois, \+2 pierres/,
      );
      assert.equal(manifest(resumed).length, 0);
      save(resumed);
      const arrived = load();
      go(arrived, 10);
      assert.deepEqual(stock(arrived), [16, 5, 39, 35]);
    }
  } finally {
    delete globalThis.localStorage;
  }
});
test("Bienvenue : port inaccessible et pas de seconde caisse", () => {
  for (const closed of ["capital", "departure"]) {
    const s = setup();
    order(s, 3, "aid-welcome");
    if (closed === "capital") s.people.length = 0;
    else s.realm.lands[3].owner = 2;
    go(s, 140);
    assert.deepEqual(stock(s), [12, 3, 39, 35]);
    assert.equal(s.realm.welcomeCrate, "cancelled");
    assert.match(s.log[0], /Caisse de bienvenue annulée.*port/);
    assert.equal(manifest(s).length, 0);
    s.people = create(35).people;
    assert.equal(quote(s, 5), undefined);
    assert.match(order(s, 5, "aid"), /Offrande/);
    assert.equal(manifest(s).length, 0);
  }
});
test("Bienvenue : la reconnaissance et l’offrande ordinaire restent disponibles", () => {
  const s = setup();
  const target = s.realm.lands.find((l) => !l.known);
  order(s, target.id, "explore");
  go(s, 120);
  assert.ok(target.known);
  assert.ok(quote(s, 3));
  assert.equal(manifest(s).length, 0);
  s.level = 4;
  assert.equal(order(s, 3, "aid-welcome"), "Action indisponible");
  assert.match(order(s, 3, "aid"), /Offrande/);
  assert.equal(s.realm.lands[3].faith, 60);
});
