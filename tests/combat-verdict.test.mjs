import assert from "node:assert/strict";
import { test } from "node:test";
import { advance, defense, order } from "../src/realm.ts";
import { publicRealmEntry } from "../src/voyage-guide.ts";
import { prepareSylve } from "./fixtures/sylve.mjs";

function finish(village, fleet, observe) {
  const end = Math.ceil(fleet.end / 10) * 10;
  while (village.realm.time < end) advance(village, undefined, observe);
}

test("Une victoire du joueur écrit son vrai verdict sans réécrire les anciennes chroniques", () => {
  const village = prepareSylve(),
    realm = village.realm;
  realm.next = 1600;
  const legacy = "Opale passe sous la bannière de Vous.";
  realm.history.unshift(legacy);
  assert.match(order(village, 5, "attack"), /Offensive · force 35/);
  assert.match(order(village, 5, "grace"), /^Grâce/);
  const attack = realm.ships.find(
    (fleet) => fleet.god === 0 && fleet.mission === "attack",
  );
  const observed = [];
  finish(village, attack, (entry) => observed.push([realm.time, entry]));
  assert.equal(realm.lands[5].owner, 0);
  assert.equal(realm.rank, 8);
  assert.deepEqual(observed, [[810, "Sylve passe sous ta bannière."]]);
  assert.deepEqual(realm.history.slice(0, 2), [
    "Niveau 8 · Empire",
    "Sylve passe sous ta bannière.",
  ]);
  const reloaded = JSON.parse(JSON.stringify(village)).realm;
  assert.ok(reloaded.history.includes(legacy));
  assert.equal(publicRealmEntry(reloaded, legacy), legacy);
});

test("Les conquêtes des autres dieux gardent le vrai nom, y compris si une colonie est perdue", () => {
  for (const [id, label, notify] of [
    [5, "Sylve passe sous la bannière de Néréos.", false],
    [1, "Colonie perdue · Opale passe sous la bannière de Néréos.", true],
  ]) {
    const village = prepareSylve(),
      realm = village.realm;
    realm.next = 1600;
    const raid = {
      from: 4,
      to: id,
      god: realm.lands[4].owner,
      mission: "raid",
      start: realm.time,
      arrival: realm.time + 10,
      end: realm.time + 20,
      strength: defense(realm.lands[id], realm) + 3,
      boost: 0,
    };
    realm.ships.push(raid);
    const observed = [];
    finish(village, raid, (entry) => observed.push(entry));
    assert.equal(realm.lands[id].owner, realm.lands[4].owner);
    assert.ok(realm.history.includes(label));
    assert.deepEqual(observed, notify ? [label] : []);
  }
});
