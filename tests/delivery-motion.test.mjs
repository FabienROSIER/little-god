import { test } from "node:test";
import assert from "node:assert/strict";
import { create, work } from "../src/sim.ts";
import {
  deliveryMotion,
  parcelPose,
  MAX_PARCELS,
  PARCEL_LIFETIME,
} from "../src/delivery-motion.ts";

function readyTown() {
  const town = create(42);
  town.people = town.people.slice(0, 1);
  const p = town.people[0];
  Object.assign(p, { x: 0, z: 2.65, wait: 0, carry: "Arbre", name: "Lis" });
  // Put the villager at their actual unloading point, not just near an arbitrary site.
  p.x = ((p.name.charCodeAt(0) % 5) - 2) * 0.52;
  p.z = 1.6 + (p.name.length % 4) * 0.35;
  return { town, p };
}

test("Un vrai dépôt produit un unique lot du bon matériau, même si le chantier dépense tout au même tick", () => {
  const { town, p } = readyTown();
  const fx = deliveryMotion();
  assert.equal(fx.frame(town, 0).length, 0);
  work(town, p, []);
  assert.equal(p.carry, undefined);
  assert.equal(town.wood, 6);
  town.wood = 0;
  town.t++;
  const snapshot = JSON.stringify(town);
  const parcels = fx.frame(town, 1 / 60);
  assert.equal(parcels.length, 1);
  assert.equal(parcels[0].kind, "Arbre");
  assert.deepEqual([parcels[0].x, parcels[0].z], [p.x, p.z]);
  const parcel = parcels[0];
  assert.equal(fx.frame(town, 0)[0], parcel);
  assert.equal(fx.frame(town, PARCEL_LIFETIME + 0.1).length, 0);
  assert.equal(JSON.stringify(town), snapshot);
});

test("Pas de faux dépôt sur cadeau de vivres, départ au large, changement de monde ou reprise", () => {
  const { town, p } = readyTown();
  const fx = deliveryMotion();
  fx.frame(town, 0);
  town.food += 12;
  town.people = [];
  town.t++;
  assert.equal(fx.frame(town, 0.1).length, 0);
  const other = structuredClone(town);
  other.people = [p];
  fx.frame(other, 0.1);
  delete p.carry;
  p.job = "Rapporte la récolte";
  p.wait = 10;
  other.t += 200;
  assert.equal(fx.frame(other, 0.1).length, 0);
  assert.equal(fx.frame(undefined, 0).length, 0);
});

test("La pause fige l’animation ; réduire les animations conserve la silhouette immobile au dépôt", () => {
  const { town, p } = readyTown();
  const fx = deliveryMotion();
  fx.frame(town, 0);
  work(town, p, []);
  town.t++;
  const parcel = fx.frame(town, 0)[0];
  const start = parcelPose(parcel, false);
  const still = parcelPose(parcel, true);
  fx.frame(town, 0);
  assert.deepEqual(parcelPose(parcel, false), start);
  fx.frame(town, 0.25);
  assert.ok(parcelPose(parcel, false).lift > start.lift);
  assert.deepEqual(parcelPose(parcel, true), still);
});

test("Les livraisons simultanées sont bornées et les reprises après changement de vue repartent propres", () => {
  const { town, p } = readyTown();
  town.people = Array.from({ length: 12 }, (_, i) => ({
    ...p,
    name: "P" + i,
    carry: i % 2 ? "Roche" : "Verger",
  }));
  const fx = deliveryMotion();
  fx.frame(town, 0);
  for (const courier of town.people) {
    delete courier.carry;
    courier.wait = 10;
    courier.job = "Rapporte la récolte";
  }
  town.t++;
  const marks = fx.frame(town, 0);
  assert.equal(marks.length, MAX_PARCELS);
  assert.ok(marks.some((v) => v.kind === "Roche"));
  assert.ok(marks.some((v) => v.kind === "Verger"));
  fx.frame(undefined, 0);
  town.t++;
  assert.equal(fx.frame(town, 0).length, 0);
});

test("Une courte visite à l’archipel ne rejoue pas un dépôt hors champ", () => {
  const { town, p } = readyTown();
  const fx = deliveryMotion();
  assert.equal(fx.frame(town, 0).length, 0);
  fx.reset(); // the Archipelago takes over the renderer
  work(town, p, []);
  town.t++; // under the 12-tick gap guard
  assert.equal(town.wood, 6);
  assert.equal(fx.frame(town, 0).length, 0);
  p.carry = "Roche";
  town.t++;
  fx.frame(town, 0.1);
  p.wait = 0;
  work(town, p, []);
  town.t++;
  assert.equal(fx.frame(town, 0)[0].kind, "Roche");
});
