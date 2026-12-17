import assert from "node:assert/strict";
import { cast, create, request, tick } from "../../src/sim.ts";
import { advance, order, orders, realm } from "../../src/realm.ts";

// This is the actual seed-678 chart before the archipelago became irregular.
export const historicalChart = [
  [0, 0],
  [9.889426615461707, -0.5851898454129696],
  [0.19918088763952257, 9.544706932827829],
  [-9.821100274845959, -10.557279211282731],
  [9.8633550260216, 9.402397359907626],
  [-10.142637838050724, 0.13032737672328953],
  [9.470265996828674, -9.913919992744923],
  [-10.60005711130798, 9.914508843421935],
  [0.6797733459621669, -10.693603567779064],
];

export function run(s, ticks) {
  for (let i = 0; i < ticks; i++) {
    tick(s);
    advance(s);
  }
}
export function until(s, time) {
  run(s, time - s.realm.time);
}
export function prepareSylve(oldChart = false, seed = 678) {
  const town = create(seed);
  while (town.level < 5 && town.t < 14_400) {
    const wish = request(town);
    if (wish?.i === 0) cast(town, 0, wish.target ?? { x: 0, z: 0 });
    tick(town);
  }
  assert.equal(town.level, 5);
  const waters = realm(town);
  if (oldChart)
    waters.lands.forEach((land, i) => {
      [land.x, land.z] = historicalChart[i];
    });
  assert.match(order(town, 1, "settle"), /Fonder une colonie/);
  assert.match(order(town, 3, "aid"), /Offrande/);
  assert.ok(orders(town, 3).some((o) => o.id === "pact" && !o.reason));
  order(town, 3, "pact");
  run(town, 610);
  assert.equal(waters.lands[1].owner, 0);
  assert.ok(waters.pacts.includes(waters.lands[3].owner));
  assert.equal(waters.lands[5].name, "Sylve");
  return town;
}
