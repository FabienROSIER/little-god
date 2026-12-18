import { test } from "node:test";
import assert from "node:assert/strict";
import { create } from "../src/sim.ts";
import { prepareSylve } from "./fixtures/sylve.mjs";
import { advance, order, orders, realm } from "../src/realm.ts";
import {
  activeOffensive,
  verdictTick,
  playerCrossing,
  voyageSeconds,
  voyageDashes,
  publicRealmEntry,
} from "../src/voyage-guide.ts";

const city = () => {
  const town = create(1);
  town.level = 3;
  town.wood = 55;
  town.food = 180;
  const r = realm(town);
  const target = r.lands
    .filter((l) => !l.known)
    .sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0];
  return { town, r, target };
};
test("La première traversée annonce le délai réel et garde le nom caché jusqu’à destination", () => {
  const { town, r, target } = city();
  const depart = order(town, target.id, "explore");
  assert.doesNotMatch(depart, new RegExp(target.name));
  const fleet = r.ships[0];
  assert.ok(playerCrossing(fleet, r.time));
  assert.equal(voyageSeconds(fleet, r.time), Math.ceil(fleet.arrival / 10));
  assert.equal(town.wood, 51);
  assert.equal(town.food, 176);
  while (r.time < fleet.arrival) advance(town);
  if (fleet.arrival % 10) {
    assert.equal(target.known, false);
    assert.equal(voyageSeconds(fleet, r.time), 1);
    assert.ok(playerCrossing(fleet, r.time));
  }
  while (r.time % 10) advance(town);
  assert.ok(target.known);
  assert.equal(playerCrossing(fleet, r.time), false);
  assert.match(r.history[0], new RegExp(target.name + " découverte"));
});

test("Avant exploration, le délai est celui du trajet réel sans dépense ni identité révélée", () => {
  for (const tide of [false, true]) {
    const { town, r, target } = city();
    r.time = 613;
    if (tide) r.tide = r.time + 60;
    const before = structuredClone(town);
    const preview = orders(town, target.id).find((item) => item.id === "explore");
    assert.ok(preview && !preview.reason);
    assert.deepEqual(town, before);
    assert.doesNotMatch(preview.detail ?? "", new RegExp(target.name));
    assert.equal(preview.cost, "4 bois · 4 vivres");
    const duration = /^Traversée ≈ (\d+) s de jeu$/.exec(preview.detail ?? "");
    assert.ok(duration);
    order(town, target.id, "explore");
    const ship = r.ships[0];
    const estimate = Number(duration[1]);
    const actual = voyageSeconds(ship, r.time);
    // Civil landings settle on the next whole second; no flickering preflight timer.
    assert.ok(actual === estimate || actual === estimate + 1);
    assert.equal(estimate, Math.ceil((ship.arrival - ship.start) / 10));
    assert.equal(target.known, false);
    assert.equal(orders(town, target.id).find((item) => item.id === "explore").detail, undefined);
  }
  const { town, target } = city();
  town.wood = 3;
  const blocked = orders(town, target.id).find((item) => item.id === "explore");
  assert.match(blocked.reason, /bois/);
  assert.equal(blocked.detail, undefined);
});

test("Le repère ignore les flottes rivales et le trafic commercial automatique", () => {
  const { town, r, target } = city();
  order(town, target.id, "explore");
  const f = r.ships[0];
  assert.equal(playerCrossing({ ...f, god: 1 }, r.time), false);
  assert.equal(
    playerCrossing({ ...f, god: 1, mission: "raid" }, r.time),
    false,
  );
  assert.equal(playerCrossing({ ...f, mission: "trade" }, r.time), false);
  assert.equal(
    playerCrossing(
      { ...f, mission: "attack", end: f.arrival + 100 },
      f.arrival,
    ),
    false,
  );
});

test("Le tracé borné suit exactement la portion naviguée de la côte vers la destination", () => {
  const d = 9.55;
  const initial = voyageDashes(4.12, d - 4.12, 0);
  assert.equal(initial.length, 4);
  assert.ok(
    initial.every((v) => v.offset > 4.12 && v.offset < d - 4.12 && !v.passed),
  );
  const half = voyageDashes(4.12, d - 4.12, 0.5);
  assert.ok(
    half[0].passed && half[1].passed && !half[2].passed && !half[3].passed,
  );
  assert.equal(voyageDashes(4.12, 4.0, 0.5).length, 0);
});
test("L’ancien message d’une sauvegarde est masqué sans toucher à son contenu", () => {
  const { r, target } = city();
  const old = "Explorer · " + target.name;
  r.history.unshift(old);
  assert.doesNotMatch(publicRealmEntry(r, old), new RegExp(target.name));
  assert.equal(r.history[0], old);
  target.known = true;
  assert.equal(publicRealmEntry(r, old), old);
});

test("Le signal de combat s’allume au vrai débarquement, pas en mer ni après la fin", () => {
  const town = prepareSylve();
  const { realm: r } = town;
  assert.match(order(town, 5, "attack"), /Offensive/);
  const fleet = r.ships.find((f) => f.mission === "attack");
  assert.ok(fleet);
  assert.ok(playerCrossing(fleet, fleet.arrival - 1));
  assert.equal(activeOffensive(fleet, fleet.arrival - 1), false);
  assert.equal(activeOffensive(fleet, fleet.arrival), true);
  assert.equal(playerCrossing(fleet, fleet.arrival), false);
  assert.equal(activeOffensive(fleet, fleet.end - 1), true);
  const delayed = { ...fleet, end: Math.ceil(fleet.end / 10) * 10 + 3 };
  assert.equal(activeOffensive(delayed, delayed.end), true);
  assert.equal(activeOffensive(delayed, verdictTick(delayed) - 1), true);
  assert.equal(activeOffensive(delayed, verdictTick(delayed)), false);
  assert.equal(activeOffensive({ ...fleet, god: 1 }, fleet.arrival), false);
  for (const mission of ["raid", "trade", "support", "explore"])
    assert.equal(activeOffensive({ ...fleet, mission }, fleet.arrival), false);
});

test("Le journal attribue un assaut du joueur repoussé sans écrire Assaut de Vous", () => {
  const town = prepareSylve();
  const { realm: r } = town;
  assert.match(order(town, 5, "attack"), /Offensive/);
  const fleet = r.ships.find((f) => f.mission === "attack");
  fleet.strength = 1;
  fleet.boost = 0;
  while (r.time < verdictTick(fleet)) advance(town);
  assert.ok(
    r.history.some((entry) =>
      entry.includes("Sylve · Votre assaut a été repoussé."),
    ),
  );
  assert.ok(r.history.every((entry) => !entry.includes("Assaut de Vous")));
});
