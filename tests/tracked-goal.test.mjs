import test from "node:test";
import assert from "node:assert/strict";
import * as goals from "../src/campaign-goals.ts";
const { seaGoal } = goals;
import { nextAscension } from "../src/ascension.ts";
import { decodeCampaignSnapshot, openCampaign, save } from "../src/save.ts";
import { create } from "../src/sim.ts";
import { generate, realm } from "../src/realm.ts";

function campaign(level = 5) {
  const town = create(42);
  town.level = level;
  realm(town);
  return town;
}

test("Le cap choisi survit au rechargement ; une ancienne partie et une Ascension n’en héritent pas", () => {
  const town = campaign();
  assert.equal(decodeCampaignSnapshot(JSON.stringify(town)).realm.goalPath, undefined);
  town.realm.goalPath = "Commerce";
  assert.equal(decodeCampaignSnapshot(JSON.stringify(town)).realm.goalPath, "Commerce");
  const next = nextAscension(town, "same", () => 99);
  assert.equal(realm(next).goalPath, undefined);
  town.realm.goalPath = "Invalide";
  const loaded = decodeCampaignSnapshot(JSON.stringify(town));
  assert.ok(loaded.realm.lands.length === 9);
  assert.equal(loaded.realm.goalPath, undefined);
});

test("Au niveau 5, le commerce suivi distingue or livré, caisse publique et compte personnel", () => {
  const town = campaign();
  const r = town.realm;
  r.goalPath = "Commerce";
  r.victories.push("Foi");
  r.gold = 999;
  r.earned = 359;
  for (const l of r.lands.slice(1, 6)) {
    l.known = true; l.owner = 0; l.route = true;
  }
  realm(town);
  const old = JSON.stringify(town);
  const objective = seaGoal(town);
  assert.equal(objective.short, "Commerce");
  assert.match(objective.detail, /Campagne gagnée/);
  assert.match(objective.detail, /Il manque 1 or livré/);
  assert.match(objective.detail, /livrent seules/);
  assert.equal(objective.target, undefined);
  assert.equal(JSON.stringify(town), old);
  r.victories.push("Commerce");
  assert.equal(seaGoal(town).title, "Titre obtenu : Commerce");
});

test("Foi ne révèle pas la brume et Territoire ne prescrit pas une attaque", () => {
  const town = campaign();
  const r = town.realm;
  r.goalPath = "Foi";
  town.glory = 200;
  town.wood = 2;
  town.food = 2;
  const faith = seaGoal(town);
  assert.match(faith.detail, /2 bois et 2 vivres/);
  assert.equal(r.lands[faith.target].known, false);
  assert.equal(faith.detail.includes(r.lands[faith.target].name), false);
  r.goalPath = "Territoire";
  const territory = seaGoal(town);
  assert.match(territory.detail, /1 \/ 8 îles/);
  assert.equal(r.lands[territory.target].owner, -1);
  assert.equal(r.lands[territory.target].known, true);
});

test("Le cap Diplomatie prend une vraie alliance, Divinité ignore les sorts ordinaires", () => {
  const town = campaign();
  const r = town.realm;
  r.goalPath = "Diplomatie";
  r.lands[3].faith = 55;
  r.gold = 4;
  const diplomacy = seaGoal(town);
  assert.equal(diplomacy.target, 3);
  assert.match(diplomacy.detail, /11 or/);
  r.goalPath = "Divinité";
  r.rank = 10;
  r.rituals = 8;
  town.casts = 99;
  assert.match(seaGoal(town).detail, /8 \/ 10 miracles de l’archipel/);
  assert.equal(seaGoal(town).target, 0);
});

test("Un brouillon de cap au niveau 4 ne force pas la victoire", () => {
  const town = campaign(4);
  town.realm = generate(42);
  town.realm.goalPath = "Commerce";
  assert.notEqual(seaGoal(town).title, "Objectif suivi : Commerce");
});

test("Un vrai refus du stockage conserve le cap précédent et n’altère rien d’autre", () => {
  const town = campaign();
  town.realm.goalPath = "Foi";
  const raw = JSON.stringify(town);
  const oldStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: () => raw,
      setItem: () => { throw new DOMException("stockage indisponible", "SecurityError"); },
    },
  });
  try {
    const current = openCampaign();
    const before = JSON.stringify(current);
    assert.equal(typeof goals.chooseTrackedGoal, "function");
    assert.equal(goals.chooseTrackedGoal(current, "Territoire", save), false);
    assert.equal(JSON.stringify(current), before);
    assert.equal(goals.chooseTrackedGoal(current, "Foi", save), false);
    assert.equal(JSON.stringify(current), before);
    delete current.realm.goalPath;
    const untracked = JSON.stringify(current);
    assert.equal(goals.chooseTrackedGoal(current, "Territoire", save), false);
    assert.equal(JSON.stringify(current), untracked);
    assert.equal(globalThis.localStorage.getItem("little-god-v1"), raw);
  } finally {
    if (oldStorage) Object.defineProperty(globalThis, "localStorage", oldStorage);
    else delete globalThis.localStorage;
  }
});

test("Une campagne modifiée dans un autre onglet ne peut pas être écrasée par le suivi", () => {
  const town = campaign();
  let raw = JSON.stringify(town);
  const oldStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: { getItem: () => raw, setItem: (_key, value) => { raw = value; } },
  });
  try {
    const current = openCampaign();
    const before = JSON.stringify(current);
    const later = JSON.stringify({ ...town, wood: town.wood + 2 });
    raw = later;
    assert.equal(goals.chooseTrackedGoal(current, "Territoire", save), false);
    assert.equal(JSON.stringify(current), before);
    assert.equal(raw, later);
  } finally {
    if (oldStorage) Object.defineProperty(globalThis, "localStorage", oldStorage);
    else delete globalThis.localStorage;
  }
});
