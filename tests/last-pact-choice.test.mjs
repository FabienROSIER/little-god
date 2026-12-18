import assert from "node:assert/strict";
import test from "node:test";
import { gods, order, orders, totals } from "../src/realm.ts";
import { lastPactChoice } from "./fixtures/pact-fork.mjs";

const actual = lastPactChoice();
const aid = (s, id) =>
  Object.fromEntries(
    orders(s, id)
      .filter((a) => a.id === "pact" || a.id === "unite")
      .map((a) => [a.id, a.detail]),
  );

for (const seed of [36, 42])
  test("Un dernier port révèle les deux issues réelles, graine " + seed, () => {
    const { s, id } =
      seed === 36 ? structuredClone(actual) : lastPactChoice(seed);
    const r = s.realm,
      l = r.lands[id],
      before = structuredClone(s),
      hints = aid(s, id),
      colonies = totals(r).colonies;
    assert.equal(hints.pact, "Victoire Diplomatie");
    assert.equal(
      hints.unite,
      "Dernier port de " +
        gods[l.owner] +
        " : une seule divinité étrangère restera.",
    );
    assert.deepEqual(s, before, "Lire les choix n’agit pas.");
    const pact = structuredClone(s),
      join = structuredClone(s);
    order(pact, id, "pact");
    order(join, id, "unite");
    assert.ok(pact.realm.victories.includes("Diplomatie"));
    assert.equal(pact.realm.gold, r.gold - 15);
    assert.equal(totals(pact.realm).colonies, colonies);
    assert.equal(join.realm.victories.includes("Diplomatie"), false);
    assert.equal(join.realm.gold, r.gold - 18);
    assert.equal(totals(join.realm).colonies, colonies + 1);
    assert.equal(
      new Set(join.realm.lands.filter((v) => v.owner > 0).map((v) => v.owner))
        .size,
      1,
    );
  });

test("Pas de verdict hors du vrai choix, ni d’information cachée", () => {
  const mirrors = {
    "une seule île en brume": (s, id) => {
      const a = s.realm.lands.find((l) => l.id !== id && l.id);
      a.known = false;
      a.name = "NOM SECRET";
    },
    "le port lui-même en brume": (s, id) => {
      s.realm.lands[id].known = false;
      s.realm.lands[id].name = "NOM SECRET";
    },
    "déjà alliée": (s, id) => s.realm.pacts.push(s.realm.lands[id].owner),
    "titre déjà acquis": (s) => s.realm.victories.push("Diplomatie"),
    "un second port de la même divinité": (s, id) => {
      s.realm.lands[1].owner = s.realm.lands[id].owner;
    },
    "trois divinités étrangères": (s, id) => {
      const absent = [1, 2, 3, 4, 5].find(
        (g) => !s.realm.lands.some((l) => l.owner === g),
      );
      s.realm.lands[1].owner = absent;
    },
    "l’autre divinité n’est pas alliée": (s) => {
      s.realm.pacts = [];
    },
    "le rattachement manque d’or": (s) => {
      s.realm.gold = 15;
    },
  };
  for (const [label, edit] of Object.entries(mirrors)) {
    const { s, id } = structuredClone(actual);
    edit(s, id);
    const hints = aid(s, id);
    assert.ok(
      Object.values(hints).every((v) => v === undefined),
      label,
    );
    assert.doesNotMatch(JSON.stringify(orders(s, id)), /NOM SECRET/, label);
  }
});
