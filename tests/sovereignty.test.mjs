import assert from "node:assert/strict";
import test from "node:test";
import { advance, defense, order, orders } from "../src/realm.ts";
import { decodeCampaignSnapshot } from "../src/save.ts";
import { verdictTick } from "../src/voyage-guide.ts";
import { tick } from "../src/sim.ts";

import { charterCampaign } from "./fixtures/sovereignty-campaign.mjs";

const outcome = charterCampaign();
const game = () => structuredClone(outcome);
const raid = (s) =>
  s.realm.ships.find((f) => f.mission === "raid" && f.to === 1 && f.god === 3);
const choices = (s, id, key) => orders(s, id).find((o) => o.id === key);
const finish = (s, deadline) => {
  while (s.realm.time < deadline) {
    tick(s);
    advance(s);
  }
};
const available = (s, key = "sovereignty") =>
  assert.equal(choices(s, 1, key)?.reason, "");

test("the player pays the same defence once, but only the exact victory grants the charter", () => {
  const ordinary = game(),
    promised = game(),
    ignored = game();
  const r = promised.realm,
    land = r.lands[1],
    f = raid(promised);
  assert.deepEqual(
    [land.name, land.pop, land.fort, f.strength, defense(land, r)],
    ["Ocre", 28, 2, 46, 43],
  );
  available(ordinary, "defend");
  available(promised);
  const old = structuredClone(r);
  order(ordinary, 1, "defend");
  order(promised, 1, "sovereignty");
  assert.deepEqual(
    [promised.stone, promised.food],
    [outcome.stone - 10, outcome.food - 12],
  );
  assert.deepEqual(
    [promised.stone, promised.food],
    [ordinary.stone, ordinary.food],
  );
  assert.equal(raid(promised).boost, raid(ordinary).boost);
  assert.deepEqual(r.lands, old.lands);
  assert.deepEqual(r.pacts, old.pacts);
  assert.notEqual(choices(promised, 1, "sovereignty")?.reason, "");
  const deadline = verdictTick(f);
  for (const s of [ordinary, promised, ignored]) finish(s, deadline);
  assert.deepEqual(
    [ordinary.realm.lands[1].owner, land.owner, ignored.realm.lands[1].owner],
    [0, 1, 3],
  );
  assert.deepEqual(
    [land.pop, land.fort, land.route, Boolean(land.workshop)],
    [28, 2, false, false],
  );
  assert.equal(land.charterGod, 1);
  assert.equal(r.pacts.filter((id) => id === 1).length, 1);
  assert.ok(r.victories.includes("Foi"), "historic titles are not revoked");
  assert.deepEqual(
    land.town.people.map((p) => p.name),
    ordinary.realm.lands[1].town.people.map((p) => p.name),
  );
});

test("in-flight promise round-trips and does not change a fort, atelier or route before verdict", () => {
  const s = game(),
    r = s.realm,
    land = r.lands[1];
  land.route = land.workshop = true; // isolated persistence witness; combat itself is unmodified.
  available(s);
  order(s, 1, "sovereignty");
  assert.deepEqual([land.owner, land.route, land.workshop], [0, true, true]);
  const continued = decodeCampaignSnapshot(JSON.stringify(s));
  assert.ok(continued?.realm);
  assert.equal(raid(continued).sovereignty, 1);
  const deadline = verdictTick(raid(s));
  finish(s, deadline);
  finish(continued, deadline);
  const snapshot = (v) => [
    [
      v.realm.lands[1].owner,
      v.realm.lands[1].route,
      Boolean(v.realm.lands[1].workshop),
    ],
    v.realm.pacts,
  ];
  assert.deepEqual(snapshot(s), [[1, false, false], s.realm.pacts]);
  assert.deepEqual(snapshot(continued), snapshot(s));
});

test("an ordinary pact with the attacker removes the raid without granting sovereignty", () => {
  const s = game(),
    r = s.realm;
  const attacker = r.lands.find((l) => l.owner === 3 && l.known);
  assert.ok(attacker);
  r.gold = 15; // one isolated assertion for affordable pre-existing pact.
  available(s);
  order(s, 1, "sovereignty");
  const deadline = verdictTick(raid(s));
  assert.equal(choices(s, attacker.id, "pact")?.reason, "");
  order(s, attacker.id, "pact");
  assert.equal(raid(s), undefined);
  finish(s, deadline);
  assert.equal(r.lands[1].owner, 0);
  assert.equal(r.lands[1].charterGod, undefined);
  assert.equal(r.pacts.includes(1), false);
});

test("a corrupted marker cannot invalidate the colony or erase paid reinforcements", () => {
  const s = game();
  available(s);
  order(s, 1, "sovereignty");
  raid(s).sovereignty = 999;
  const reread = decodeCampaignSnapshot(JSON.stringify(s));
  assert.ok(reread?.realm);
  assert.equal(raid(reread).sovereignty, undefined);
  assert.equal(raid(reread).boost, -18);
  finish(reread, verdictTick(raid(reread)));
  assert.equal(reread.realm.lands[1].owner, 0);
});

test("no pledge when the colony is already safe, a rival still has land, or the raid is absent", () => {
  const tests = [
    (s) => {
      s.legacy = 0;
    },
    (s) => {
      s.realm.lands[1].known = false;
    },
    (s) => {
      raid(s).strength = 40;
    },
    (s) => {
      raid(s).strength = 70;
    },
    (s) => {
      s.realm.ships = s.realm.ships.filter((f) => f !== raid(s));
    },
  ];
  for (const change of tests) {
    const s = game();
    change(s);
    assert.equal(choices(s, 1, "sovereignty"), undefined);
    const resources = [s.stone, s.food];
    order(s, 1, "sovereignty");
    assert.deepEqual([s.stone, s.food], resources);
  }
  const s = game();
  const old = s.realm.lands[1];
  available(s);
  order(s, 1, "sovereignty");
  // The chosen sovereign gets another port (e.g. a colonist fleet already at sea).
  s.realm.lands[2].owner = 1;
  const restarted = decodeCampaignSnapshot(JSON.stringify(s));
  assert.equal(raid(restarted).sovereignty, 1);
  finish(restarted, verdictTick(raid(restarted)));
  assert.match(restarted.realm.history[0], /Charte annulée.*a déjà repris un port/);
  finish(s, verdictTick(raid(s)));
  assert.equal(old.owner, 0);
  assert.equal(old.charterGod, undefined);
  assert.match(s.realm.history[0], /Charte annulée.*a déjà repris un port/);
});

test("reloading duplicate promises drops the ambiguity without removing the raids or their paid defence", () => {
  const s = game();
  available(s);
  order(s, 1, "sovereignty");
  const f = raid(s);
  s.realm.ships.push({ ...f, start: f.start - 1 });
  const restored = decodeCampaignSnapshot(JSON.stringify(s));
  assert.ok(restored?.realm);
  const attackers = restored.realm.ships.filter(
    (x) => x.to === 1 && x.god === 3 && x.mission === "raid",
  );
  assert.equal(attackers.length, 2);
  assert.ok(
    attackers.every((x) => x.sovereignty === undefined && x.boost === -18),
  );
});

test("independence persists after rupture and cannot be reclaimed through gifts alone", () => {
  const s = game();
  available(s);
  order(s, 1, "sovereignty");
  finish(s, verdictTick(raid(s)));
  const land = s.realm.lands[1];
  assert.equal(land.owner, 1);
  assert.equal(choices(s, 1, "break")?.reason, "");
  order(s, 1, "break");
  assert.equal(s.realm.pacts.includes(1), false);
  // Resources for this specific price/availability guard; combat witness above is natural.
  s.food = 120;
  s.wood = 120;
  s.realm.gold = 120;
  for (let i = 0; i < 4; i++) order(s, 1, "aid");
  assert.equal(land.faith, 100);
  assert.equal(
    choices(s, 1, "unite")?.reason,
    "Indépendance garantie par la charte",
  );
  const reloaded = decodeCampaignSnapshot(JSON.stringify(s));
  assert.equal(
    choices(reloaded, 1, "unite")?.reason,
    "Indépendance garantie par la charte",
  );
  assert.equal(reloaded.realm.pacts.includes(1), false);
  assert.equal(choices(reloaded, 1, "attack")?.reason, "");
});

test("the charter does not reveal who occupies undiscovered islands", () => {
  const obscure = game();
  obscure.realm.lands[2].known = false;
  const uncertain = structuredClone(obscure);
  uncertain.realm.lands[2].owner = 1;
  for (const s of [obscure, uncertain]) {
    available(s,"defend");
    assert.equal(choices(s, 1, "sovereignty"), undefined);
  }
  available(game());
});

test("the old colonial shortage warning is cleared at independence, without filling the local pantry", () => {
  const s = game();
  available(s);
  order(s, 1, "sovereignty");
  const deadline = verdictTick(raid(s));
  finish(s, deadline-1);
  const land = s.realm.lands[1];
  land.crisis = 1;
  land.town.food = 2;
  finish(s, deadline);
  assert.equal(land.owner, 1);
  assert.equal(land.crisis, 0);
  assert.ok(land.town.food < land.pop);
});
