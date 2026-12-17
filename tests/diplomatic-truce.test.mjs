import test from "node:test";
import assert from "node:assert/strict";
import * as archipelago from "../src/realm.ts";
import { lastKnownPortCampaign } from "./fixtures/last-port.mjs";
const checkpoint = lastKnownPortCampaign();
const advice = (s) => archipelago.diplomaticTruceAdvice?.(s);
const attack = (s) => s.realm.ships.find((f) => f.mission === "raid");

test("la trêve réellement disponible peut être proposée pour conserver le dernier port connu", () => {
  const s = structuredClone(checkpoint);
  const f = attack(s);
  const port = s.realm.lands[f.to];
  assert.equal(port.name, "Sylve");
  assert.equal(s.realm.lands.filter((l) => l.owner === port.owner).length, 1);
  assert.equal(f.strength, 32);
  const before = structuredClone(s);
  const tip = advice(s);
  assert.equal(tip?.port.id, f.to);
  assert.equal(tip?.action.id, "peace");
  assert.equal(tip?.action.cost, "55 énergie · 30 ferveur");
  assert.deepEqual(s, before, "un conseil ne dépense ni ne suspend rien");
  archipelago.order(s, 0, "peace");
  assert.equal(advice(s), undefined);
});

test("aucun conseil ne dévoile un port en brume ni le raid parti d’une île non révélée", () => {
  const s = structuredClone(checkpoint);
  const f = attack(s);
  s.realm.lands[f.to].known = false;
  assert.equal(advice(s), undefined);
  s.realm.lands[f.to].known = true;
  s.realm.lands[f.from].known = false;
  assert.equal(advice(s), undefined);
});

test("une trêve inabordable ou un dernier port qui tient déjà ne provoque pas de conseil", () => {
  const s = structuredClone(checkpoint);
  s.energy = 54;
  assert.equal(advice(s), undefined);
  s.energy = 100;
  s.realm.cooldown = s.realm.time + 80;
  assert.equal(advice(s), undefined);
  s.realm.cooldown = 0;
  attack(s).strength = 1;
  assert.equal(advice(s), undefined);
});

test("avec un troisième dieu vivant, ou un autre port du défenseur, la trêve n'est pas signalée comme critique", () => {
  const s = structuredClone(checkpoint);
  const f = attack(s);
  const spare = s.realm.lands.find((l) => l.owner === f.god && l.id !== f.from);
  spare.owner = 3;
  assert.equal(advice(s), undefined);
  spare.owner = s.realm.lands[f.to].owner;
  assert.equal(advice(s), undefined);
  spare.owner = f.god;
  s.realm.time = Math.ceil(f.end / 10) * 10;
  assert.equal(advice(s), undefined);
});
