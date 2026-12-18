import {
  create,
  populate,
  work,
  type State,
  type Person,
  type Kind,
} from "./sim.ts";
import type { Land, Realm } from "./realm.ts";
import { height } from "./world.ts";

export function localSeed(seed: number, id: number) {
  return (seed + 7919 * id) >>> 0;
}
const lots = [
  [-2, -0.6],
  [2, -0.9],
  [2.5, 2],
  [-2.4, 2.2],
  [1.8, 4.6],
  [-1.9, 4.6],
];
/** Extra building that is already complete when five founders land. */
export function foundingBuilding(biome: Land["kind"]) {
  return biome === 2 ? "Champ" : biome === 8 ? "Sanctuaire" : undefined;
}
export function settlement(seed: number, l: Land, founders?: Person[]) {
  const s = create(seed);
  s.sites = s.sites.filter(
    (v, i) => v.kind !== "Maison" && (l.kind !== 6 || i % 4 === 0),
  );
  for (const site of s.sites) {
    if (l.kind === 3 && site.x < 0) site.kind = "Roche";
    if (l.kind === 8 && site.kind === "Arbre") site.kind = "Verger";
  }
  s.people = [];
  if (l.owner < 0) return s;
  s.food = Math.max(16, l.pop * 2);
  s.log = [l.name + " · " + l.pop + " habitants"];
  s.serial = 64 + l.id * 48;

  s.level = Math.min(5, 3 + Math.floor(l.pop / 10));
  function build(kind: Kind, x: number, z: number) {
    s.sites = s.sites.filter(
      (v) => v.stock < 0 || Math.hypot(v.x - x, v.z - z) > 1.42,
    );
    s.sites.push({
      kind,
      x,
      z,
      built: 1,
      fire: 0,
      stock: -1,
      tier: s.level - 2,
    });
  }
  for (const [x, z] of lots.slice(0, Math.min(6, 1 + Math.ceil(l.pop / 6))))
    build("Maison", x, z);
  const starting = foundingBuilding(l.kind);
  if (l.pop >= 10 || starting === "Champ") build("Champ", 5, 2.6);
  if (l.pop >= 18 || starting === "Sanctuaire") build("Sanctuaire", -5, 1.8);
  // Every biome must support food gathering and house construction.
  for (const [i, kind] of (["Verger", "Arbre", "Roche"] as const).entries()) {
    if (!s.sites.some((v) => v.kind === kind && !v.cinder))
      s.sites.push({
        kind,
        x: -4 + i * 4,
        z: -3,
        stock: 10,
        fire: 0,
        built: 1,
        tier: 1,
      });
  }
  if (founders?.length === l.pop) {
    s.people = founders.map((p, i) => ({
      ...p,
      target: -1,
      wait: 0,
      x: (i - 2) * 0.34,
      z: 6.5,
    }));
  } else populate(s, l.pop);

  return s;
}

export function cinderField(l: Land) {
  if (l.kind === 5 && l.known && l.owner >= 0)
    return l.town?.sites.find((site) => site.cinder === true);
}
export function townFor(seed: number, l: Land) {
  const town = (l.town ??= settlement(localSeed(seed, l.id), l));
  if (l.kind === 5 && l.known && l.owner >= 0 && !cinderField(l)) {
    // An old terrace, independent of the settlement's ordinary farm and lots.
    const corners = [
      [-4.6, 2.4], [-4.6, -1.7], [5.1, -2.1], [-3.4, 5.25], [3.3, 5.4],
      [5.6, 4], [-5.7, 0.1], [6.1, 0], [1, -4.5], [-2, -4.2],
      [3.6, -3.4], [-4.7, -4], [-6.6, -2.4], [6.6, 2.1],
    ];
    const fits = ([x, z]: number[]) =>
      height(town.seed, x, z) > 0.45 &&
      town.sites.every((b) => Math.hypot(b.x - x, b.z - z) > 1.65) &&
      lots.every(([hx, hz]) => Math.hypot(hx - x, hz - z) > 1.65) &&
      Math.hypot(x - 5, z - 2.6) > 1.65 &&
      Math.hypot(x + 5, z - 1.8) > 1.65;
    let site = corners.find(fits);
    if (!site) {
      // Dense vegetation can hide the authored spots. Prefer the nearest open
      // terrace rather than erasing a live resource or overlapping a future lot.
      for (let radius = 3.5; radius <= 7 && !site; radius += 0.5)
        for (let i = 0; i < 48 && !site; i++) {
          const angle = (i / 48) * 2 * Math.PI;
          const point = [radius * Math.cos(angle), radius * Math.sin(angle)];
          if (fits(point)) site = point;
        }
    }
    if (site)
      town.sites.push({
        x: site[0], z: site[1], kind: "Roche", stock: -1,
        built: 0.14, fire: 0, tier: 1, ash: true, cinder: true,
      });
  }
  return town;
}
export function localLife(seed: number, r: Realm) {
  // Stagger the islands. Each resident advances five times per simulated second.
  for (const l of r.lands) {
    if (!l.id || l.owner < 0 || l.id % 2 !== r.time % 2) continue;
    const s = townFor(seed, l);
    s.t++;
    const fighting = r.ships.some(
      (f) =>
        f.to === l.id &&
        f.arrival <= r.time &&
        (f.mission === "raid" || f.mission === "attack"),
    );
    const buildings = s.sites.filter(
      (v) => v.stock < 0 && v.built === 1 && v.kind !== "Champ",
    );
    for (const v of s.sites) {
      if (v.stock >= 0) v.stock = Math.min(12, v.stock + 0.014);
      if (v.kind === "Champ" && v.built === 1 && s.t % 60 === 0) s.food += 3;
    }
    // A shortage concerns the granary, not the rain or the next harvest.
    s.dry = 0;
    const refuge = fighting
      ? buildings.filter((v) => v.kind === "Maison")
      : null;
    for (const [index, p] of s.people.entries()) {
      if (fighting) p.fear = 6;
      work(s, p, buildings, refuge?.[index % refuge.length]);
    }
    s.food = Math.min(180, s.food);
    s.wood = Math.min(180, s.wood);
    s.stone = Math.min(180, s.stone);
  }
}
export const settlementGrowthLimit = (fort: number) => 12 + 8 * fort;

export function developTown(seed: number, l: Land) {
  const s = townFor(seed, l);
  const homes = s.sites.filter((b) => b.kind === "Maison");
  const capacity = homes.filter((h) => h.built === 1).length * 8;
  const limit = settlementGrowthLimit(l.fort);
  if (
    l.pop >= capacity - 2 &&
    capacity < limit &&
    homes.length < lots.length &&
    homes.every((h) => h.built === 1) &&
    s.wood >= 6 &&
    s.stone >= 2
  ) {
    const [x, z] = lots[homes.length];
    s.wood -= 6;
    s.stone -= 2;
    s.sites.push({
      x,
      z,
      kind: "Maison",
      built: 0.06,
      stock: -1,
      fire: 0,
      tier: 1,
    });
  }
  const starving = s.people.findIndex((p) => p.hunger >= 105);
  if (starving >= 0 && l.pop > 1) {
    s.people.splice(starving, 1);
    l.pop--;
    l.loyalty = Math.max(0, l.loyalty - 5);
    return "Un habitant a quitté " + l.name + " par manque de vivres.";
  }
  let birth: string | undefined;
  if (
    l.pop < Math.min(capacity, limit) &&
    l.loyalty >= 50 &&
    !l.crisis &&
    s.food >= 6 &&
    s.people.every((p) => p.hunger < 70)
  ) {
    s.food -= 3;
    populate(s, 1);
    l.pop++;
    birth = "Naissance à " + l.name + " · " + s.people.at(-1)!.name;
  }
  // An arriving crew can cross a threshold without a birth, even at capacity.
  for (const [minimum, kind, x, z] of [
    [10, "Champ", 5, 2.6],
    [18, "Sanctuaire", -5, 1.8],
  ] as const)
    if (l.pop >= minimum && !s.sites.some((v) => v.kind === kind && !v.cinder))
      s.sites.push({ x, z, kind, stock: -1, fire: 0, tier: 1, built: 0.06 });
  return birth;
}
