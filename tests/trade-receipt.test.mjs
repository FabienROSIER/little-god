import assert from "node:assert/strict";
import test from "node:test";
import { create, populate } from "../src/sim.ts";
import { advance, order, realm } from "../src/realm.ts";

function sailing(withWorkshop = false) {
  const s = create(42);
  s.level = 4;
  s.food = 190;
  s.wood = s.stone = 50;
  s.event = s.birth = 99999;
  populate(s, 14);
  const r = realm(s);
  r.next = 999999;
  const port = r.lands.find((land) => land.kind === 2);
  assert.notEqual(port.id, 0);
  order(s, port.id, "settle");
  while (r.time < 190) advance(s);
  assert.equal(port.owner, 0);
  order(s, port.id, "route");
  assert.equal(port.route, true);
  if (withWorkshop) {
    order(s, port.id, "workshop");
    assert.equal(port.workshop, true);
    port.town.wood = port.town.stone = 40;
  }
  while (r.time < 200) advance(s);
  const f = r.ships.find((ship) => ship.mission === "trade");
  assert.equal(f.from, port.id);
  assert.equal(f.to, 0);
  assert.notEqual(f.end % 10, 0); // arrival tick and actual credit differ in this fixture
  return { s, r, port, f };
}

test("Le fret n’émet son reçu exact qu’au crédit réel dans la capitale", () => {
  const { s, r, port, f } = sailing(true);
  const seen = [];
  const collect = (ticket) => seen.push([r.time, ticket]);
  const stock = { food: s.food, gold: r.gold, earned: r.earned };
  const settleAt = Math.ceil(f.end / 10) * 10;
  while (r.time < settleAt - 1) advance(s, collect);
  assert.deepEqual(seen, []);
  assert.equal(s.food, stock.food);
  assert.equal(r.gold, stock.gold);
  advance(s, collect);
  assert.equal(s.food, stock.food + 16);
  assert.equal(r.gold, stock.gold + 8); // 3 from trade, 5 from the workshop actually funded
  assert.equal(r.earned, stock.earned + 8);
  assert.deepEqual(seen, [
    [
      settleAt,
      {
        from: port.id,
        name: port.name,
        food: 16,
        wood: 0,
        stone: 0,
        glory: 0,
        gold: 8,
      },
    ],
  ]);
  assert.equal(r.ships.includes(f), false);
  for (let i = 0; i < 10; i++) advance(s, collect);
  assert.equal(seen.length, 1);
  assert.equal(JSON.stringify(s).includes('"tradeReceipt"'), false);
});

test("Une route perdue en mer ne crédite et n’annonce aucun fret", () => {
  const { s, r, port, f } = sailing();
  port.route = false;
  const before = [s.food, r.gold, r.earned];
  const seen = [];
  for (let i = 0; i < 120; i++) advance(s, (ticket) => seen.push(ticket));
  assert.equal(r.ships.includes(f), false);
  assert.deepEqual([s.food, r.gold, r.earned], before);
  assert.deepEqual(seen, []);
});
