import { strict as assert } from "node:assert";
import { test } from "node:test";
import { create } from "../src/sim.ts";
import { advance, order, realm } from "../src/realm.ts";
import * as guide from "../src/voyage-guide.ts";

const explore = () => {
  const town = create(2);
  Object.assign(town, { level: 3, wood: 30, food: 40 });
  const waters = realm(town);
  const target = waters.lands[2];
  assert.equal(target.known, false);
  assert.equal(order(town, target.id, "explore"), guide.UNKNOWN_VOYAGE);
  assert.deepEqual([town.wood, town.food], [26, 36]);
  const arrival = Math.ceil(waters.ships[0].end / 10) * 10;
  return { town, target, waters, arrival };
};

test("une vraie découverte n'annonce le nom qu'à l'arrivée, une fois, même après reprise", () => {
  let { town, target, waters, arrival } = explore();
  const events = [], observe = (event) => events.push(event);
  while (waters.time < arrival - 1) advance(town, undefined, undefined, observe);
  assert.equal(target.known, false);
  assert.ok(waters.history.every((entry) => !entry.includes(target.name)));
  assert.deepEqual(events, []);
  town = structuredClone(town);
  advance(town, undefined, undefined, observe);
  assert.equal(town.realm.lands[target.id].known, true);
  assert.deepEqual(events, [{ id: target.id, entry: town.realm.history[0] }]);
  assert.match(events[0].entry, new RegExp("^" + target.name + " découverte · "));
  assert.equal(town.realm.ships.length, 0);
  town = structuredClone(town);
  for (let i = 0; i < 30; i++) advance(town, undefined, undefined, observe);
  assert.equal(events.length, 1);
});

test("pas d'annonce si l'île était déjà révélée par un autre événement pendant le trajet", () => {
  const { town, target, waters, arrival } = explore();
  target.known = true;
  const events = [];
  while (waters.time < arrival) advance(town, undefined, undefined, (event) => events.push(event));
  assert.deepEqual(events, []);
  assert.ok(waters.history.every((entry) => !entry.includes(" découverte · ")));
});

test("le reçu statique ne remplace que le départ du même bateau ou le journal passif", () => {
  assert.equal(typeof guide.discoveryAnnouncement, "function");
  const discovery = { id: 2, entry: "Sylve découverte · Forêt" };
  assert.equal(guide.discoveryAnnouncement(discovery, false, undefined), discovery.entry);
  assert.equal(guide.discoveryAnnouncement(discovery, false, { key: "explore", island: 2 }), discovery.entry);
  assert.equal(guide.discoveryAnnouncement(discovery, false, { key: "explore", island: 4 }), undefined);
  assert.equal(guide.discoveryAnnouncement(discovery, false, { key: "trade", island: 2 }), undefined);
  assert.equal(guide.discoveryAnnouncement(discovery, true, undefined), undefined);
});
