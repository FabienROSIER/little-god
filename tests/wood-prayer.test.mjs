import assert from "node:assert/strict";
import test from "node:test";
import { load, save } from "../src/save.ts";
import {
  cast,
  create,
  prioritizeHarvest,
  request,
  tick,
  work,
} from "../src/sim.ts";

const near = { x: 0, z: 0 };
const far = { x: 7, z: 3 };

function island() {
  const s = create(42);
  s.event = 10_000;
  return s;
}

function advanceTo(s, time) {
  while (s.t < time) tick(s);
}

function reload(s) {
  let payload;
  globalThis.localStorage = {
    getItem: () => payload,
    setItem: (_, data) => (payload = data),
  };
  assert.ok(save(s));
  const resumed = load();
  assert.ok(resumed);
  assert.equal(resumed.version, 1);
  return resumed;
}

test("près du village, la prière attend le premier retour de bois", () => {
  const s = island();
  assert.equal(request(s)?.i, 1);
  assert.ok(cast(s, 1, near));
  assert.equal(s.energy, 85);
  assert.equal(s.wood, 4);
  assert.equal(s.glory, 0);
  assert.equal(s.favors ?? 0, 0);
  assert.equal(request(s)?.pending, true);

  while (s.wood === 4 && s.t < 100) {
    assert.equal(s.favors ?? 0, 0);
    tick(s);
  }

  assert.equal(s.wood, 6);
  assert.equal(s.favors, 1);
  assert.equal(s.answeredAt, s.t);
  assert.ok(s.glory >= 8);
  assert.ok(
    s.log.some(
      (line) =>
        line.startsWith("Prière exaucée") &&
        s.people.some((p) => line.includes(p.name)),
    ),
  );
  assert.equal(request(s)?.pending, undefined);
  advanceTo(s, 250);
  assert.equal(s.favors, 1);
});

test("un lancer proche après cinq secondes change le prochain trajet malgré les départs déjà engagés", () => {
  const s = create(1);
  s.event = 10_000;
  advanceTo(s, 50);
  const routes = () => s.people.map(({ target, carry }) => [target, carry]);
  const before = routes();
  assert.ok(cast(s, 1, near));
  assert.deepEqual(routes(), before);
  assert.equal(s.favors ?? 0, 0);

  advanceTo(s, 150);
  assert.equal(s.favors, 1);
});

test("une seule collecte proche est dédiée à la prière", () => {
  const s = island();
  const n = s.sites.length;
  assert.ok(cast(s, 1, near));
  s.wood = 12; // Sans la prière, le prochain trajet est destiné à la pierre.
  const tree = s.sites[n];
  const [first, second] = s.people;
  for (const p of [first, second])
    Object.assign(p, { x: tree.x, z: tree.z, hunger: 0, fatigue: 0 });

  work(s, first, []);
  assert.equal(first.carry, "Arbre");
  work(s, second, []);
  assert.equal(s.sites[second.target]?.kind, "Roche");
});

for (const [mode, job] of [
  ["vivres", "Cueille"],
  ["repos", "Se repose"],
  ["chantier", "Construit"],
  ["ordre pierre", "Extrait la pierre"],
]) {
  test("une prière du bois ne remplace pas : " + mode, () => {
    const s = island();
    const n = s.sites.length;
    assert.ok(cast(s, 1, near));
    const tree = s.sites[n];
    const worker = s.people[0];
    Object.assign(worker, { x: tree.x, z: tree.z, hunger: 0, fatigue: 0 });
    if (mode === "vivres") s.food = 25;
    if (mode === "repos") worker.fatigue = 90;
    if (mode === "chantier") s.sites[0].built = 0.4;
    if (mode === "ordre pierre") assert.ok(prioritizeHarvest(s, "stone"));

    work(s, worker, []);
    assert.equal(worker.job, job);
    assert.equal(worker.carry, undefined);
  });
}

test("régénérer une forêt sans planter ne lance pas l’attente d’une livraison", () => {
  const s = island();
  const tree = s.sites.find((site) => site.kind === "Arbre");
  while (s.sites.length < 205) s.sites.push({ ...tree });
  assert.equal(request(s)?.i, 1);
  assert.ok(cast(s, 1, near));
  assert.equal(s.sites.length, 205);
  assert.equal(request(s)?.pending, undefined);
  assert.equal(s.favors ?? 0, 0);
});

test("planter loin n’exauce rien, même si les villageois livrent leur bois habituel", () => {
  const s = island();
  const n = s.sites.length;
  assert.ok(cast(s, 1, far));
  assert.ok(s.sites.length > n);
  advanceTo(s, 650);

  assert.ok(s.sites.filter((site) => site.kind === "Maison").length > 2);
  assert.equal(s.favors ?? 0, 0);
  assert.equal(s.answeredAt, undefined);
});

test("on peut corriger une plantation éloignée en replantant près du village", () => {
  const s = island();
  assert.ok(cast(s, 1, far));
  assert.ok(cast(s, 1, near));
  assert.equal(s.favors ?? 0, 0);

  advanceTo(s, 90);
  assert.equal(s.favors, 1);
});

test("replanter n’étend pas l’attente et les arbres restent récoltables après", () => {
  const s = island();
  for (const p of s.people) p.wait = 465;
  assert.ok(cast(s, 1, far));
  advanceTo(s, 300);
  const n = s.sites.length;
  assert.ok(cast(s, 1, near));
  assert.ok(s.sites.length > n);
  const tree = s.sites[n];
  const worker = s.people[0];
  Object.assign(worker, { x: tree.x, z: tree.z, wait: 0, target: n });
  tick(s);
  assert.equal(worker.carry, "Arbre");
  worker.wait = 150;
  advanceTo(s, 449);
  assert.equal(request(s)?.pending, true);

  Object.assign(worker, { x: -0.52, z: 2.65, wait: 0 });
  tick(s);
  assert.equal(request(s)?.pending, undefined);
  assert.equal(request(s)?.i, 1);
  assert.equal(s.wood, 6);
  assert.equal(s.favors ?? 0, 0);
  assert.ok(s.log.some((line) => line.includes("pas reçu le bois")));
});

test("une ancienne sauvegarde v1 ne crédite pas du bois déjà en route", () => {
  const s = island();
  const source = s.sites.findIndex((site) => site.kind === "Arbre");
  const p = s.people[0];
  Object.assign(p, {
    x: s.sites[source].x,
    z: s.sites[source].z,
    target: source,
  });
  tick(s);
  assert.equal(p.carry, "Arbre");
  const resumed = reload(s);

  assert.ok(cast(resumed, 1, near));
  const worker = resumed.people[0];
  // Lio pose son chargement devant les maisons ; il l’avait avant l’intervention.
  Object.assign(worker, { x: -0.52, z: 2.65, wait: 0 });
  tick(resumed);
  assert.equal(resumed.wood, 6);
  assert.equal(resumed.favors ?? 0, 0);
});

test("le bois en route garde sa provenance après sauvegarde et recharge", () => {
  const s = island();
  const n = s.sites.length;
  assert.ok(cast(s, 1, near));
  const tree = s.sites[n];
  Object.assign(s.people[0], { x: tree.x, z: tree.z, target: n });
  tick(s);
  assert.equal(s.people[0].carry, "Arbre");
  assert.equal(s.favors ?? 0, 0);

  const resumed = reload(s);
  advanceTo(s, 100);
  advanceTo(resumed, 100);
  assert.equal(resumed.favors, 1);
  assert.deepEqual(resumed, s);
});

test("une dépense de chantier le même tick n’efface pas la livraison utile", () => {
  const s = island();
  s.t = 208;
  s.wood = 7;
  s.stone = 4;
  for (const p of s.people) p.wait = 100;
  const n = s.sites.length;
  assert.ok(cast(s, 1, near));
  const tree = s.sites[n];
  const worker = s.people[0];
  Object.assign(worker, { x: tree.x, z: tree.z, wait: 0, target: n });
  tick(s);
  assert.equal(worker.carry, "Arbre");
  assert.equal(s.favors ?? 0, 0);

  Object.assign(worker, { x: -0.52, z: 2.65, wait: 0 });
  tick(s);
  assert.equal(s.wood, 0);
  assert.equal(s.stone, 0);
  assert.ok(s.sites.some((site) => site.kind === "Maison" && site.built < 1));
  assert.equal(s.favors, 1);
  assert.equal(s.answeredAt, 210);
});

test("une urgence a la priorité sans annuler une livraison commencée", () => {
  const s = island();
  assert.ok(cast(s, 1, near));
  advanceTo(s, 20);
  s.dry = 240;
  assert.equal(request(s)?.i, 0);
  assert.ok(cast(s, 0, near));
  assert.equal(s.dry, 0);
  assert.equal(s.favors, 1);
  assert.equal(request(s)?.pending, true);

  advanceTo(s, 100);
  assert.equal(s.favors, 2);
});
