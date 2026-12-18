import test from "node:test";
import assert from "node:assert/strict";
import * as rules from "../src/realm.ts";
import { lastKnownPortCampaign } from "./fixtures/last-port.mjs";

test("confirmer avertit des pertes réelles dès l'ordre et distingue la victoire et le rappel", () => {
  const town = lastKnownPortCampaign();
  const r = town.realm;
  const azur = r.lands[5];
  const sylve = r.lands[7];
  const forts = r.lands.map(l => l.fort);
  const untouched = structuredClone(town);
  const copy = rules.offensiveOrderWarning(r, azur);
  assert.match(copy, /Départ : guerre ouverte, influence −15 ici et jusqu’à −5 ailleurs/);
  assert.match(copy, /Victoire : les rivaux se fortifient/);
  assert.match(copy, /Rappel avant l’arrivée : moitié bois\/vivres ; n’annule ni la guerre ni la perte d’influence/);
  assert.deepEqual(town, untouched, "ne rien faire dans la confirmation équivaut à annuler");
  rules.order(town, azur.id, "attack");
  assert.equal(r.war, true);
  assert.equal(azur.faith, 0);
  assert.equal(sylve.faith, 10);
  assert.deepEqual(r.lands.map(l => l.fort), forts, "aucun fort dès l’ordre");
  rules.order(town, azur.id, "recall");
  assert.equal(r.war, true);
  assert.equal(azur.faith, 0);
  assert.equal(sylve.faith, 10);
  assert.deepEqual(r.lands.map(l => l.fort), forts);
  assert.match(rules.offensiveOrderWarning(r, azur), /Guerre déjà ouverte/i);
  assert.doesNotMatch(rules.offensiveOrderWarning(r, azur), /−(?:0|30) ici/);
});

test("l'avis n'annonce ni perte inexistante ni nom d’une île en brume", () => {
  const town = lastKnownPortCampaign(), r = town.realm;
  for (const l of r.lands) if (l.owner > 0) l.faith = 0;
  const azur = r.lands[5], fog = r.lands[7];
  assert.match(rules.offensiveOrderWarning(r, azur), /aucune influence à perdre/);
  fog.known = false;
  const copy = rules.offensiveOrderWarning(r, azur);
  fog.faith = 90;
  assert.equal(rules.offensiveOrderWarning(r, azur), copy);
  assert.ok(!copy.includes(fog.name));
});
