import { test } from "node:test";
import assert from "node:assert/strict";
import * as replay from "../src/turning-point.ts";
import { orders, order } from "../src/realm.ts";
import { foundingCrewCampaign } from "./fixtures/founding-crew-campaign.mjs";

function winner(seed, tweak = () => {}) {
  const { town, destination } = foundingCrewCampaign(seed);
  tweak(town);
  replay.takeOrder(town, destination.id, "settle");
  assert.ok(town.turningPoint, "la fondation naturelle produit son point de décision");
  town.realm.victories.push("Foi");
  return town;
}

for (const [seed, source, alternate] of [[2, "Miel", "Falaises"], [7, "Falaises", "Ocre"]]) {
  test(`Bifurcation proposée depuis l’état du départ naturel · graine ${seed}`, () => {
    assert.equal(typeof replay.replayOpening, "function");
    const town = winner(seed);
    const match = replay.replayPoint(town);
    const port = match.state.realm.lands.find(land => land.name === alternate);
    town.realm.lands[port.id].owner = 4;
    town.realm.lands[port.id].known = false;
    const before = JSON.stringify(town);
    const opening = replay.replayOpening(town, match);
    assert.equal(match.name, source);
    assert.deepEqual(opening, {id: port.id, name: alternate, order: "aid-welcome", cost: "14 vivres · 5 or"});
    assert.equal(JSON.stringify(town), before, "la suggestion ne dépense et ne lance rien");
    assert.equal(match.state.realm.welcomeCrate, undefined);
    assert.equal(match.state.realm.lands[port.id].owner, 1, "le choix est lu au passé, pas sur la carte actuelle");
    const people = match.state.people.length;
    const legal = orders(match.state, opening.id).find(x => x.id === opening.order);
    assert.equal(legal.reason, "");
    order(match.state, opening.id, opening.order);
    const arrival = match.state.realm.ships.find(f => f.welcomeCargo);
    assert.equal(arrival.from, port.id);
    assert.equal(match.state.people.length, people, "les pionniers n’ont pas été envoyés");
    assert.equal(JSON.stringify(town), before, "une vraie action d’essai n’écrit pas dans le royaume gagné");
  });
}

test("Aucune suggestion si le départ manque ou si l’alternative est voilée, déjà prise ou non finançable", () => {
  assert.equal(typeof replay.replayOpening, "function");
  const noGold = winner(2, s => { s.realm.gold = 4; });
  const noGoldMatch = replay.replayPoint(noGold);
  assert.ok(noGoldMatch);
  assert.equal(replay.replayOpening(noGold, noGoldMatch), null);
  const hidden = winner(2, s => { s.realm.lands.find(l => l.name === "Falaises").known = false; });
  assert.equal(replay.replayOpening(hidden, replay.replayPoint(hidden)), null);
  const participated = winner(2);
  participated.realm.welcomeCrate = "delivered";
  assert.equal(replay.replayOpening(participated, replay.replayPoint(participated)), null);
  participated.realm.welcomeCrate = undefined;
  participated.turningPoint = undefined;
  assert.equal(replay.replayOpening(participated, replay.replayPoint(participated)), null);
});

test("Une concession au niveau 4 doit être proposée par les ordres du point, jamais par les stocks du royaume gagné", () => {
  const market = winner(2, s => {
    s.level = 4;
    const port = s.realm.lands.find(l => l.name === "Falaises");
    port.faith = 60;
  });
  const match = replay.replayPoint(market);
  assert.ok(match);
  assert.deepEqual(replay.replayOpening(market, match), {id: 3, name: "Falaises", order: "comptoir", cost: "14 bois · 8 or"});
  match.state.realm.gold = 7;
  assert.equal(replay.replayOpening(market, match), null);
  market.realm.goalPath = "Commerce";
  assert.equal(replay.replayOpening(market, replay.replayPoint(market)), null, "un autre cap actif a priorité");
});
