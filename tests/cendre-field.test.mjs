import test from "node:test";
import assert from "node:assert/strict";
import { create, costs, request, cast, tick } from "../src/sim.ts";
import { advance, orders, order, realm } from "../src/realm.ts";
import { decodeCampaignSnapshot } from "../src/save.ts";
import { nativeCinderPort as nativePort } from "./fixtures/cendre-campaign.mjs";

function openAt(seed) {
  const town = create(seed);
  town.level = 3;
  const r = realm(town);
  return [town, r.lands.find((l) => l.kind === 5)];
}
function getAction(s, l) {
  return orders(s, l.id).find((o) => o.id === "cinder-rain");
}
function getField(l) {
  return l.town?.sites.find((site) => site.cinder === true);
}

test("Cendre dévoile l’ancien champ uniquement après reconnaissance", () => {
  let found, seed;
  for (let i = 1; i < 100; i++) {
    const [s, l] = openAt(i);
    if (l.owner > 0 && !l.known) {
      found = [s, l];
      seed = i;
      break;
    }
  }
  assert.ok(found);
  const [unseen, l] = found;
  assert.equal(
    getField(l),
    undefined,
    "aucune cendre ajoutée tant que Cendre est inconnue",
  );
  assert.equal(getAction(unseen, l), undefined);
  const [s, visible] = nativePort(seed, l.id);
  assert.equal(visible.known, true);
  assert.equal(getField(visible)?.ash, true);
  assert.ok(getAction(s, visible));
  assert.equal(
    s.realm.lands.some((island) => island.kind !== 5 && getField(island)),
    false,
  );
});

test("Pluie prélève le vrai prix, sans bonus immédiat ou paiement répété", () => {
  const [s, l] = nativePort(1);
  assert.equal(getField(l)?.ash, true);
  const before = JSON.stringify(s);
  s.level = 2;
  assert.match(getAction(s, l).reason, /niveau 3/);
  order(s, l.id, "cinder-rain");
  assert.equal(getField(l)?.ash, true);
  s.level = 3;
  s.energy = costs[0] - 1;
  assert.match(getAction(s, l).reason, /énergie/);
  const below = JSON.stringify(s);
  order(s, l.id, "cinder-rain");
  assert.equal(JSON.stringify(s), below);
  s.energy = costs[0];
  const action = getAction(s, l),
    title = JSON.stringify(s.realm.victories),
    rituals = s.realm.rituals,
    faith = s.glory,
    centralFood = s.food,
    food = l.town.food;
  assert.match(action.title, /Dégager l’ancien champ/);
  assert.equal(action.reason, "");
  assert.equal(action.cost, "12 énergie");
  action.execute();
  assert.equal(s.energy, 0);
  assert.equal(getField(l)?.ash, undefined);
  assert.ok(getField(l).built < 1, "les ouvriers doivent encore reconstruire");
  assert.equal(getField(l).kind, "Champ");
  assert.equal(l.town.food, food);
  assert.equal(s.food, centralFood);
  assert.equal(s.glory, faith);
  assert.equal(s.realm.rituals, rituals);
  assert.equal(JSON.stringify(s.realm.victories), title);
  const paid = JSON.stringify(s);
  action.execute();
  order(s, l.id, "cinder-rain");
  assert.equal(JSON.stringify(s), paid);
  assert.notEqual(before, paid);
});

test("Une vraie récolte suit le chantier ; reprendre la sauvegarde ne recrée pas l’obstacle", () => {
  let [s, l] = nativePort(1);
  const id = l.id,
    branch = decodeCampaignSnapshot(JSON.stringify(s));
  assert.equal(getField(branch.realm.lands[id]).ash, true);
  order(s, id, "cinder-rain");
  s = decodeCampaignSnapshot(JSON.stringify(s));
  l = s.realm.lands[id];
  assert.equal(getField(l).ash, undefined);
  assert.ok(
    l.town.sites.some((v) => !v.cinder && v.kind === "Champ" && v.built === 1),
    "le champ normal n’a pas été remplacé",
  );
  const initial = l.town.food;
  let completed = 0,
    produced = 0;
  for (let i = 1; i <= 950; i++) {
    if (i % 10 === 0) {
      const w = request(s);
      if (w && (w.i === 0 || w.i === 2))
        cast(s, w.i, w.target ?? { x: 0, z: 0 });
    }
    tick(s);
    advance(s);
    tick(branch);
    advance(branch);
    if (getField(l).built === 1 && !completed) completed = i;
    if (completed && l.town.food > branch.realm.lands[id].town.food + 2)
      produced = i;
  }
  assert.ok(completed, "le champ a été réellement bâti par les habitants");
  assert.ok(produced, "le village restauré vit d’au moins une récolte réelle");
  assert.ok(l.town.food >= initial);
  assert.equal(getField(branch.realm.lands[id]).built, 0.14);
  assert.equal(getAction(s, l), undefined);
  assert.deepEqual(s.realm.victories, branch.realm.victories);
});

test("Les villages sauvegardés avant le champ gardent réserves, habitants et parcelles", () => {
  const [s, l] = nativePort(1);
  const ruined = getField(l);
  assert.ok(ruined);
  l.town.sites.splice(l.town.sites.indexOf(ruined), 1);
  // A v1 save without the optional site is the old game format.
  const before = structuredClone(l.town);
  const loaded = decodeCampaignSnapshot(JSON.stringify(s));
  const port = loaded.realm.lands[l.id];
  assert.deepEqual(port.town, before);
  realm(loaded);
  assert.equal(getField(port).ash, true);
  const { sites, ...state } = port.town;
  const { sites: oldSites, ...oldState } = before;
  assert.deepEqual(state, oldState);
  assert.deepEqual(
    sites.filter((site) => !site.cinder),
    oldSites,
  );
});
