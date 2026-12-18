import test from "node:test";
import assert from "node:assert/strict";
import { advance, orders, realm, resistance } from "../src/realm.ts";
import { cast, chooseVillagePlan, create, request, tick } from "../src/sim.ts";
import { decodeCampaignSnapshot } from "../src/save.ts";
import { takeOrder } from "../src/turning-point.ts";

function act(s, id, key) {
  if (!orders(s, id).some(o => o.id === key && !o.reason)) return false;
  takeOrder(s, id, key);
  return true;
}
function pulse(s) {
  const prayer = request(s);
  if (s.t % 10 === 0 && (prayer?.i === 0 || prayer?.i === 2))
    cast(s, prayer.i, prayer.target ?? {x: 0, z: 0});
  tick(s);
  if (s.level >= 3 && !s.realm) realm(s);
  advance(s);
}
function cendreAt(threshold, excludedKind) {
  const s = create(8);
  let founded;
  for (let i = 0; i < 24_000; i++) {
    if (i === 50) cast(s, 1, {x: 2, z: 0});
    if (i === 180) chooseVillagePlan(s, "harbor");
    const r = s.realm;
    if (r && i % 10 === 0) {
      if (s.level >= 5 && !founded) {
        for (const l of r.lands)
          if (l.id && l.known && l.owner < 0 && l.kind !== excludedKind && act(s, l.id, "settle")) {
            founded = l;
            break;
          }
      }
      if (!r.ships.some(f => f.god === 0 && f.mission === "explore")) {
        const fog = r.lands.filter(l => !l.known)
          .sort((a,b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z));
        for (const l of fog) if (act(s, l.id, "explore")) break;
      }
      if (founded?.owner === 0 && threshold > 9) {
        if (!founded.fort) act(s, founded.id, "build");
        const threat = r.ships.find(f => f.to === founded.id && f.god !== 0 && f.mission === "raid");
        if (threat && !resistance(founded, r, threat).repelled)
          for (const key of ["defend", "grace", "shield", "surge"]) {
            act(s, founded.id, key);
            if (resistance(founded, r, threat).repelled) break;
          }
      }
      if (founded?.owner === 0 && founded.pop === threshold) {
        assert.equal(founded.name, "Cendre");
        return s;
      }
    }
    pulse(s);
  }
  assert.fail("Cendre n’a pas atteint le seuil voulu par croissance normale");
}
const buildings = (land, kind) => land.town.sites.filter(b => b.kind === kind);

for (const [threshold, excludedKind, target, verdict, capacity, kind] of [
  [9, 2, 5, 10_400, 12, "Champ"],
  [17, 8, 2, 12_000, 20, "Sanctuaire"],
]) test(`le retour des renforts déclenche le bâtiment ${kind} sans doublon`, () => {
  let supported = cendreAt(threshold, excludedKind);
  const ordinary = structuredClone(supported);
  for (const s of [supported, ordinary]) {
    assert.ok(act(s, target, "attack"), "offensive du royaume");
    assert.ok(act(s, target, "grace"), "Grâce des deux côtés pour isoler le retour");
  }
  assert.ok(act(supported, target, "reinforce-1"));
  assert.equal(supported.realm.lands[1].pop, threshold - 3);
  const names = supported.realm.ships.find(f => f.detachment).detachment.crew.map(p => p.name);
  while (!supported.realm.ships.some(f => f.detachment?.returning)
    && supported.realm.time < verdict) pulse(supported);
  assert.ok(supported.realm.ships.some(f => f.detachment?.returning));
  let sawThresholdWithoutBirth = false;
  supported = decodeCampaignSnapshot(JSON.stringify(supported));
  assert.ok(supported, "La campagne en cours reste valide et reprenable");
  for (const s of [supported, ordinary]) {
    while (s.realm.time < verdict) {
      const wasAway = s.realm.ships.some(f => f.detachment?.returning);
      pulse(s);
      if (wasAway && !s.realm.ships.some(f => f.detachment)
        && s.realm.lands[1].pop === threshold + 1) sawThresholdWithoutBirth = true;
    }
    assert.equal(s.realm.lands[target].owner, 0, "Même conquête dans les deux parties");
    assert.equal(s.realm.lands[1].pop, capacity, "Cendre au plafond dans les deux parties");
    assert.equal(s.realm.lands[1].owner, 0);
  }
  assert.ok(sawThresholdWithoutBirth);
  assert.ok(names.every(name => supported.realm.lands[1].town.people.some(p => p.name === name)));
  assert.equal(buildings(ordinary.realm.lands[1], kind).length, 1);
  assert.equal(buildings(supported.realm.lands[1], kind).length, 1);
  for (let i = 0; i < 600; i++) pulse(supported);
  assert.equal(buildings(supported.realm.lands[1], kind).length, 1);
});
