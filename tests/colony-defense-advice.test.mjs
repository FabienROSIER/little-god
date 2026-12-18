import assert from "node:assert/strict";
import test from "node:test";
import * as warfare from "../src/realm.ts";
import {
  firstColonyRaid,
  raidOnFirstColony,
} from "./fixtures/colony-defense.mjs";

const miel = firstColonyRaid();
const givre = firstColonyRaid(100);
const advice = (s) =>
  warfare.colonyDefenseAdvice?.(
    s.realm.lands[1],
    s.realm,
    raidOnFirstColony(s),
    warfare.orders(s, 1),
  );

test("à Miel, les Renforts rejoignent la garde à égalité sans débiter le joueur dans l’aperçu", () => {
  const s = structuredClone(miel);
  const snapshot = structuredClone(s);
  assert.equal(raidOnFirstColony(s).strength, 32);
  assert.equal(advice(s)?.action, "defend");
  assert.deepEqual(s, snapshot);
  warfare.order(s, 1, "defend");
  assert.equal(advice(s), undefined, "ne pas pousser à une dépense superflue");
});

test("à Givre, le Bouclier couvre le raid que ni Renforts ni un fort ne suffisent à repousser", () => {
  const s = structuredClone(givre);
  assert.equal(raidOnFirstColony(s).strength, 55);
  assert.equal(advice(s)?.action, "shield");
  s.energy = 44;
  assert.equal(
    advice(s),
    undefined,
    "ne pas recommander un miracle inabordable",
  );
});

test("un fort suffit si l’écart est de dix, mais les vivres locaux ne financent pas les Renforts", () => {
  const s = structuredClone(miel);
  s.food = 11;
  assert.equal(s.realm.lands[1].town.food, 168);
  assert.notEqual(advice(s)?.action, "defend");
  raidOnFirstColony(s).strength = 24;
  assert.equal(advice(s)?.action, "build");
  s.stone = 15;
  assert.equal(advice(s)?.action, "shield");
});

test("un Bouclier qui expire au vrai tick du verdict n’est pas une protection", () => {
  const s = structuredClone(givre);
  const land = s.realm.lands[1];
  assert.equal(raidOnFirstColony(s).end, 10736);
  s.realm.shieldReady = 11340;
  land.shield = 10740;
  assert.match(advice(s)?.text ?? "", /ne couvre pas/);
  assert.equal(advice(s)?.action, undefined);
  land.shield = 10741;
  assert.equal(advice(s), undefined);
});

test("le conseil ne s’applique ni en brume, ni à une offensive, ni quand le raid est terminé", () => {
  const s = structuredClone(miel);
  const land = s.realm.lands[1];
  const raid = raidOnFirstColony(s);
  const get = () =>
    warfare.colonyDefenseAdvice?.(land, s.realm, raid, warfare.orders(s, 1));
  land.known = false;
  assert.equal(get(), undefined);
  land.known = true;
  raid.mission = "attack";
  assert.equal(get(), undefined);
  raid.mission = "raid";
  s.realm.time = 10470;
  assert.equal(get(), undefined);
});

test("Grâce suffit à égalité et passe avant le Bouclier, sans lancer d’ordre", () => {
  const s = structuredClone(miel);
  const land = s.realm.lands[1];
  const raid = raidOnFirstColony(s);
  s.stone = 9;
  raid.strength = warfare.defense(land, s.realm) + 7;
  s.realm.time = raid.end - 51;
  const snapshot = structuredClone(s);
  assert.equal(advice(s)?.action, "grace", "la Grâce réellement disponible et suffisante est proposée");
  assert.deepEqual(s, snapshot, "l’aperçu ne doit pas dépenser");
  s.realm.time = raid.end - 50;
  assert.equal(advice(s)?.action, "shield", "à cinq secondes, Grâce est trop tardive");
  s.realm.time = raid.end - 51;
  raid.strength++;
  assert.equal(advice(s)?.action, "shield", "+7 ne suffit pas à sauver le raid");
  raid.strength--;
  s.stone = 16;
  assert.equal(advice(s)?.action, "build", "le choix du fort existant garde priorité");
});
