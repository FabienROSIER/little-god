import { random, height, dist, type Point } from "./world.ts";
import {
  LIGHTNING_AREA,
  METEOR_AREA,
  PEOPLE_AREA,
  SITE_AREA,
} from "./spell-area.ts";
export const powers = [
  "Pluie",
  "Végétation",
  "Nourriture",
  "Bénédiction",
  "Foudre",
  "Météorite",
  "Vent",
];
export const costs = [12, 15, 18, 25, 30, 70, 20],
  unlock = [0, 0, 0, 15, 30, 85, 50];
export const BLESSING_SECONDS = 35;
const blessingTicks = BLESSING_SECONDS * 10;
export const levels = [
  "Campement",
  "Hameau",
  "Village",
  "Bourgade",
  "Cité sacrée",
];
export type Kind =
  "Maison" | "Arbre" | "Roche" | "Verger" | "Sanctuaire" | "Champ";
export type Site = Point & {
  kind: Kind;
  stock: number;
  fire: number;
  ruinsUntil?: number;
  cinder?: true;
  ash?: true;
  built: number;
  tier: number;
};
export type Person = Point & {
  name: string;
  hunger: number;
  fatigue: number;
  faith: number;
  job: string;
  target: number;
  wait: number;
  bless: number;
  fear: number;
  carry?: Kind;
  prayerWood?: { seed: number; until: number };
};
type WoodPrayer = { until: number; trees: number[] };
export type State = {
  version: number;
  turningPoint?: import("./turning-point.ts").TurningPoint;
  seed: number;
  rng: number;
  t: number;
  energy: number;
  glory: number;
  food: number;
  wood: number;
  stone: number;
  level: number;
  people: Person[];
  sites: Site[];
  log: string[];
  dry: number;
  event: number;
  birth: number;
  serial: number;
  tutorial: number;
  casts: number;
  crowned?: boolean;
  realm?: import("./realm.ts").Realm;
  legacy?: number;
  favors?: number;
  answeredAt?: number;
  woodPrayer?: WoodPrayer;
  harborFirst?: true;
  recovery?: number;
  surge?: number;
  resettlementAt?: number;
};
export type HarvestMaterial = "wood" | "stone";
export const BUILD_MATERIALS = { wood: 9, stone: 4 } as const;
type HarvestPriority = Readonly<{ material: HarvestMaterial; until: number }>;
const harvestOrderDuration = 450;
const woodPrayerDuration = 450;
const woodPrayerWalkRadius = 2.4;
const storageCapacity = (s: State) => 35 + s.level * 35;

function activeWoodPrayer(s: State): WoodPrayer | undefined {
  const prayer = s.woodPrayer;
  if (
    prayer &&
    Number.isSafeInteger(prayer.until) &&
    prayer.until > s.t &&
    Array.isArray(prayer.trees)
  )
    return prayer;
}
// A short-lived order is local to this village, not copied into saves or trials.
const harvestOrders = new WeakMap<State, HarvestPriority>();

export function activeHarvestPriority(s: State): HarvestPriority | undefined {
  const order = harvestOrders.get(s);
  if (!order) return;
  if (
    s.t >= order.until ||
    s[order.material] >= BUILD_MATERIALS[order.material]
  ) {
    harvestOrders.delete(s);
    return;
  }
  return order;
}

export function prioritizeHarvest(
  s: State,
  material: HarvestMaterial | null,
): boolean {
  const current = activeHarvestPriority(s);
  if (material === null) return !!current && harvestOrders.delete(s);
  if (
    current?.material === material ||
    s[material] >= BUILD_MATERIALS[material]
  )
    return false;
  harvestOrders.set(s, { material, until: s.t + harvestOrderDuration });
  return true;
}

// Both projects already exist. The preference only swaps their order once.
export function canChooseVillagePlan(s: State): boolean {
  if (!s.people.length || s.level >= 3) return false;
  let homes = 0;
  for (const site of s.sites) {
    if (site.kind === "Champ") return false;
    if (site.kind === "Maison") homes++;
  }
  return homes === 2 || homes === 3;
}

export function chooseVillagePlan(s: State, plan: "field" | "harbor"): boolean {
  const harborFirst = plan === "harbor";
  if (!canChooseVillagePlan(s) || harborFirst === (s.harborFirst === true))
    return false;
  if (harborFirst) s.harborFirst = true;
  else delete s.harborFirst;
  return true;
}

export function note(s: State, msg: string) {
  s.log.unshift(msg);
  s.log.length = Math.min(8, s.log.length);
}
function add(s: State, kind: Kind, x: number, z: number, built = 1) {
  s.sites.push({ x, z, kind, stock: 10, fire: 0, built, tier: 1 });
}
export function populate(s: State, n: number) {
  for (let i = 0; i < n; i++) {
    const id = s.serial++;
    s.people.push({
      x: random(s) * 2 - 1,
      z: 2 + random(s),
      name:
        "Lio Maé Tao Inès Noé Yuna Sol Mira Nao Lou Iris Milo Pia Alba Elio Sia".split(
          " ",
        )[id % 16] + (id >= 16 ? " " + (1 + (id >> 4)) : ""),
      hunger: random(s) * 30,
      fatigue: random(s) * 55,
      faith: 45,
      job: "Explore",
      target: -1,
      wait: 0,
      bless: 0,
      fear: 0,
    });
  }
}
export const VILLAGE_RETURN = { people: 4, food: 8, time: 120 } as const;

export function startVillageReturn(s: State) {
  if (
    s.people.length ||
    s.resettlementAt !== undefined ||
    s.food < VILLAGE_RETURN.food
  )
    return false;
  s.food -= VILLAGE_RETURN.food;
  s.resettlementAt = s.t + VILLAGE_RETURN.time;
  return true;
}

// The village clock calls this explicitly, not the cloned challenge worlds.
export function settleVillageReturn(s: State) {
  if (s.resettlementAt === undefined || s.t < s.resettlementAt) return false;
  delete s.resettlementAt;
  if (s.people.length) return false;
  populate(s, VILLAGE_RETURN.people);
  note(s, "Quatre arrivants au village");
  return true;
}

export function create(seed: number): State {
  const s: State = {
    version: 1,
    seed,
    rng: seed,
    t: 0,
    energy: 100,
    glory: 0,
    food: 32,
    wood: 4,
    stone: 2,
    level: 1,
    people: [],
    sites: [],
    log: ["Votre peuple découvre son île."],
    dry: 0,
    event: 650,
    birth: 350,
    serial: 0,
    tutorial: 0,
    casts: 0,
  };
  add(s, "Maison", -2.05, -0.6);
  add(s, "Maison", 2.15, -0.95);
  for (let i = 0; i < 850 && s.sites.length < 66; i++) {
    const x = random(s) * 18 - 9,
      z = random(s) * 16 - 8,
      y = height(seed, x, z);
    if (
      y < 0.55 ||
      y > 2.65 ||
      Math.hypot(x, z - 1) < 4.25 ||
      (z > 2 && Math.abs(x) < 4.2) ||
      Math.sin(x * 1.35 + (seed % 9)) + Math.cos(z * 1.18) < -0.25 ||
      s.sites.some((b) => dist(b, { x, z }) < 1.08)
    )
      continue;
    add(s, i % 6 === 0 ? "Roche" : i % 5 === 0 ? "Verger" : "Arbre", x, z);
  }
  // Keep the initial economy viable even for sparse forests.
  for (const [index, kind] of ["Roche", "Verger", "Arbre"].entries()) {
    if (!s.sites.some((b) => b.kind === kind))
      s.sites[index + 2].kind = kind as Kind;
  }
  populate(s, 8);
  return s;
}
export const belief = (s: State) =>
  s.people.reduce((v, p) => v + p.faith, 0) / Math.max(1, s.people.length);
/** Prévoit le déplacement des foyers sans modifier l’île. */
export function windPlan(
  s: State,
  q: Point,
): { cleared: Site[]; spread: Site[] } {
  const cleared = s.sites.filter(
    (b) => b.stock >= 0 && b.fire && dist(b, q) < SITE_AREA,
  );
  const clearedSites = new Set(cleared);
  const spread = new Set<Site>();
  for (const b of cleared) {
    const next = s.sites.find(
      (c) =>
        c.stock >= 0 &&
        c.x > b.x &&
        !clearedSites.has(c) &&
        dist(c, b) < 2.6 &&
        c.kind !== "Roche",
    );
    // Deux foyers peuvent viser le même site, sans chercher de deuxième cible.
    if (next) spread.add(next);
  }
  return { cleared, spread: [...spread] };
}
export function effect(s: State, i: number, q: Point) {
  const wind = i === 6 ? windPlan(s, q) : undefined;
  const near = wind
    ? []
    : s.sites.filter(
        (b) =>
          (b.stock >= 0 || (i === 0 && b.cinder && b.ash)) &&
          dist(b, q) < (i === 5 ? METEOR_AREA : SITE_AREA),
      );
  const fires = near.filter((b) => b.fire);
  const before = s.sites.length;
  const drought = s.dry > 0;
  const stores = s.food;
  let damaged = 0,
    blessed = 0;
  if (i === 0) s.dry = 0;
  if (i === 1 || i === 2) {
    for (let j = 0; j < (i === 1 ? 10 : 1); j++) {
      const x = q.x + (j ? random(s) * 4 - 2 : 0),
        z = q.z + (j ? random(s) * 4 - 2 : 0);
      if (
        s.sites.length < 205 &&
        height(s.seed, x, z) > 0.45 &&
        !s.sites.some((b) => dist(b, { x, z }) < 1)
      )
        add(s, i === 1 ? "Arbre" : "Verger", x, z);
    }
    if (i === 2) s.food = Math.min(70 + s.level * 70, s.food + 18);
  }
  for (const b of near) {
    if (i === 0) {
      b.fire = 0;
      if (b.cinder && b.ash) {
        delete b.ash;
        b.kind = "Champ";
      }
    }
    if (i <= 1 && b.stock >= 0) b.stock = Math.min(15, b.stock + 5);
    if (
      i === 4 &&
      b.stock >= 0 &&
      dist(b, q) < LIGHTNING_AREA &&
      b.kind !== "Roche"
    ) {
      damaged++;
      b.fire = 125;
      b.built = Math.max(0.08, b.built - 0.28);
    }
    if (i === 5 && b.stock >= 0) {
      b.fire = 0;
      damaged++;
      if (house(b)) {
        b.ruinsUntil = s.t + 290;
        s.wood = Math.floor(s.wood * 0.66);
        s.stone = Math.floor(s.stone * 0.7);
        s.food = Math.floor(s.food * 0.6);
      }
      b.built = 0.02;
      b.stock = 0;
    }
  }
  if (wind) {
    for (const b of wind.cleared) b.fire = 0;
    for (const b of wind.spread) b.fire = 95;
    s.surge = s.t + 230;
  }
  if (
    damaged &&
    s.sites.some((b) => (house(b) && b.fire) || (b.ruinsUntil ?? 0) > s.t)
  ) {
    s.recovery = s.t + (i === 5 ? 660 : 240);
    s.birth = Math.max(s.birth, s.recovery);
  }
  for (const p of s.people)
    if (dist(p, q) < PEOPLE_AREA) {
      if (i === 3) {
        p.bless = blessingTicks;
        p.fatigue = Math.max(0, p.fatigue - 50);
        blessed++;
      }
      if (i === 4 || i === 5) {
        p.fear = 55;
        p.hunger += i === 5 ? 55 : 15;
      }
      p.faith = Math.max(
        0,
        Math.min(100, p.faith + (i === 5 ? -35 : i === 4 ? -12 : 9)),
      );
    }
  const result = [
    fires.length
      ? fires.length + " foyer(s) éteint(s)"
      : drought
        ? "Sécheresse terminée"
        : "Réserves naturelles arrosées",
    s.sites.length > before
      ? "+" + (s.sites.length - before) + " arbres"
      : "Ressources régénérées",
    "+" + (s.food - stores) + " vivres",
    blessed + " habitant(s) bénis · " + BLESSING_SECONDS + " s",
    damaged + " départ(s) de feu",
    damaged +
      " site(s) touché(s)" +
      (stores > s.food ? " · −" + (stores - s.food) + " vivres" : ""),
    "Transport accéléré · 23 s",
  ][i];
  note(s, powers[i] + " · " + result);
}
type PrayerRequest = {
  i: number;
  message: string;
  target?: Site;
  pending?: true;
};

// A request follows an actual shortage or a hazard. Only player actions earn favors.
export function request(s: State): PrayerRequest | undefined {
  if (!s.people.length) return;
  const fire = s.sites.find((b) => b.fire > 0 && b.stock >= 0);
  if (fire) return { i: 0, message: "Éteindre le feu", target: fire };
  if (s.dry) return { i: 0, message: "Mettre fin à la sécheresse" };
  if (s.food < s.people.length * 2)
    return { i: 2, message: "Apporter des vivres" };
  if (activeWoodPrayer(s))
    return { i: 1, message: "Bois planté, livraison attendue", pending: true };
  if ((s.answeredAt ?? -800) + 700 > s.t) return;
  if (
    s.glory >= unlock[3] &&
    s.people.some((p) => p.job === "Construit" && !p.bless)
  )
    return { i: 3, message: "Bénir les bâtisseurs" };
  if (s.wood < BUILD_MATERIALS.wood)
    return { i: 1, message: "Du bois pour le village" };
  if (
    s.glory >= unlock[6] &&
    s.people.some((p) => p.carry) &&
    !(s.surge && s.surge > s.t)
  )
    return { i: 6, message: "Accélérer le transport" };
}
function answerPrayer(s: State, proof?: string) {
  s.answeredAt = s.t;
  s.favors = (s.favors ?? 0) + 1;
  s.glory += 8;
  s.birth = Math.max(s.t, s.birth - 110);
  note(s, "Prière exaucée · " + (proof ? proof + " · " : "") + "+8 ferveur");
}

export function cast(s: State, i: number, q: Point) {
  if (
    !(i in costs) ||
    s.energy < costs[i] ||
    s.glory < unlock[i] ||
    height(s.seed, q.x, q.z) < 0.1
  )
    return false;
  if (i === 3 && !s.people.some((p) => dist(p, q) < PEOPLE_AREA)) return false;
  if (i === 2 && s.food >= 70 + 70 * s.level) return false;
  const wish = request(s),
    count = s.sites.length;
  s.energy -= costs[i];
  s.casts++;
  effect(s, i, q);
  if (i === 1) {
    const active = activeWoodPrayer(s);
    if (count < s.sites.length && (active || wish?.i === i)) {
      // Additional planting can change the route, but not reset the deadline.
      const prayer =
        active ??
        (s.woodPrayer = { until: s.t + woodPrayerDuration, trees: [] });
      for (let id = count; id < s.sites.length; id++) prayer.trees.push(id);
    }
    return true;
  }
  if (
    wish?.i === i &&
    (!wish.target || !wish.target.fire) &&
    (i !== 3 ||
      s.people.some(
        (p) => p.job === "Construit" && p.bless === blessingTicks,
      )) &&
    (s.answeredAt ?? -150) + 150 <= s.t
  )
    answerPrayer(s);
  return true;
}
const house = (b: Site) => ["Maison", "Champ", "Sanctuaire"].includes(b.kind);
const unavailable = (b: Site, time: number) =>
  b.ash || b.fire || (b.ruinsUntil ?? 0) > time || (!house(b) && b.stock < 1);

function preferredDeposit(s: State): Kind | undefined {
  const order = activeHarvestPriority(s);
  if (!order) return;
  const kind = order.material === "wood" ? "Arbre" : "Roche";
  if (s.sites.some((site) => site.kind === kind && !unavailable(site, s.t)))
    return kind;
}
function carriesPrayerWood(s: State, p: Person, prayer: WoodPrayer) {
  return (
    p.carry === "Arbre" &&
    p.prayerWood?.seed === s.seed &&
    p.prayerWood.until === prayer.until
  );
}

function nearbyPrayerTree(s: State, worker: Person): number | undefined {
  const prayer = activeWoodPrayer(s);
  if (!prayer || s.wood >= storageCapacity(s)) return;
  if (s.sites.some((b) => house(b) && b.built < 1 && !unavailable(b, s.t)))
    return;
  // A single short trip can answer the prayer without redirecting existing work.
  for (const p of s.people) {
    if (carriesPrayerWood(s, p, prayer)) return;
    const target = s.sites[p.target];
    if (target && prayer.trees.includes(p.target) && !unavailable(target, s.t))
      return;
  }

  let closest = woodPrayerWalkRadius;
  let pick: number | undefined;
  for (const id of prayer.trees) {
    const b = s.sites[id];
    if (b?.kind !== "Arbre" || unavailable(b, s.t)) continue;
    const d = dist(worker, b);
    if (d >= closest) continue;
    closest = d;
    pick = id;
  }
  return pick;
}

// Slide around hut footprints. Only completed structures obstruct workers.
function walk(
  p: Person,
  x: number,
  z: number,
  speed: number,
  buildings: Site[],
  goal?: Site,
) {
  const dx = x - p.x,
    dz = z - p.z,
    d = Math.hypot(dx, dz);
  let vx = dx / d,
    vz = dz / d;
  for (const b of buildings) {
    if (b === goal) continue;
    const u = b.x - p.x,
      v = b.z - p.z,
      along = u * vx + v * vz,
      side = v * vx - u * vz;
    if (along <= 0 || along >= d || along > 1.35 || Math.abs(side) > 0.94)
      continue;
    const sign = side >= 0 ? 1 : -1;
    const shift = sign * (1.04 - Math.abs(side));
    const len = Math.hypot(along, shift);
    const forward = along / len,
      offset = shift / len;
    const tx = forward * vx + offset * vz;
    vz = forward * vz - offset * vx;
    vx = tx;
    break;
  }
  p.x += vx * speed;
  p.z += vz * speed;
}
export function work(s: State, p: Person, buildings: Site[], shelter?: Point) {
  p.hunger += 0.09;
  p.fatigue += 0.074;
  if (p.bless) p.bless--;
  if (p.hunger > 48 && s.food >= 1) {
    s.food--;
    p.hunger -= 44;
    p.faith = Math.min(100, p.faith + 2);
  }
  if (p.hunger > 78) p.faith = Math.max(0, p.faith - 0.08);
  if (p.fear) {
    p.fear--;
    p.job = "Fuit";
    if (shelter) {
      p.job = "À l’abri";
      p.x += (shelter.x - p.x) * 0.075;
      p.z += (shelter.z + 0.75 - p.z) * 0.075;
    } else {
      p.x *= 0.967;
      p.z += (2 - p.z) * 0.035;
    }
    p.target = -1;
    return;
  }
  if (p.wait > 0) {
    p.wait--;
    return;
  }
  const speed =
    (p.bless ? 0.22 : 0.115) * (p.carry && (s.surge ?? 0) > s.t ? 1.8 : 1);
  if (p.carry) {
    const x = ((p.name.charCodeAt(0) % 5) - 2) * 0.52,
      z = 1.6 + (p.name.length % 4) * 0.35,
      d = Math.hypot(x - p.x, z - p.z);
    p.job = "Rapporte la récolte";
    if (d > speed) {
      walk(p, x, z, speed, buildings);
      return;
    }
    const order = activeHarvestPriority(s);
    const prayer = p.prayerWood ? activeWoodPrayer(s) : undefined;
    const answered =
      prayer && carriesPrayerWood(s, p, prayer) && s.wood < storageCapacity(s);
    if (p.carry === "Arbre") s.wood += 2;
    else if (p.carry === "Roche") s.stone += 2;
    else s.food += s.dry ? 1 : p.bless ? 6 : 3;
    // A chantier may spend this very delivery later in the same tick.
    if (order && !activeHarvestPriority(s))
      note(
        s,
        "Récolte prioritaire terminée · " +
          (order.material === "wood" ? "Bois livré" : "Pierre livrée"),
      );
    if (answered) {
      delete s.woodPrayer;
      answerPrayer(s, p.name + " a rapporté le bois");
    }
    delete p.carry;
    delete p.prayerWood;
    p.wait = 10;
    return;
  }
  let b = s.sites[p.target];
  if (!b || unavailable(b, s.t)) {
    let best = Infinity;
    p.target = -1;
    const resting = p.fatigue > 85;
    const hungry = s.food < s.people.length * 4;
    const order = resting || hungry ? undefined : preferredDeposit(s);
    const want = resting
      ? "Maison"
      : hungry
        ? "Verger"
        : (order ?? (s.wood < 2 * s.stone + 5 ? "Arbre" : "Roche"));
    const prayerTree =
      resting || hungry || order === "Roche"
        ? undefined
        : nearbyPrayerTree(s, p);
    for (const [id, c] of s.sites.entries()) {
      if (unavailable(c, s.t)) continue;
      const priority =
        house(c) && c.built < 1 && p.fatigue < 85 && s.food > 3
          ? 0
          : id === prayerTree
            ? 0.5
            : c.kind === want
              ? 1
              : c.kind === "Verger"
                ? 2
                : 3;
      const cost = priority * 30 + dist(p, c) + random(s) * 3;
      if (cost < best) {
        best = cost;
        p.target = id;
      }
    }
    if (p.target < 0) return;
    b = s.sites[p.target];
  }
  const d = dist(b, p);
  p.job =
    b.built < 1 && house(b)
      ? "Construit"
      : {
          Arbre: "Coupe du bois",
          Verger: "Cueille",
          Roche: "Extrait la pierre",
          Maison: "Se repose",
          Champ: "Moissonne",
          Sanctuaire: "Prie",
        }[b.kind];
  if (d > (house(b) ? 1.05 : 0.64)) {
    walk(p, b.x, b.z, speed, buildings, b);
    return;
  }
  p.wait = p.bless ? 10 : 23;
  const source = p.target;
  p.target = -1;
  if (house(b) && b.built < 1) {
    b.built = Math.min(1, b.built + (p.bless ? 0.16 : 0.068));
    if (b.built === 1)
      note(s, b.kind === "Maison" ? "Maison achevée !" : b.kind + " achevé !");
  } else if (b.kind === "Maison") {
    p.fatigue = 0;
    p.wait = 45;
  } else if (b.kind === "Sanctuaire") p.faith = 100;
  else {
    b.stock--;
    p.carry = b.kind;
    if (b.kind === "Arbre") {
      const prayer = activeWoodPrayer(s);
      if (prayer?.trees.includes(source))
        p.prayerWood = { seed: s.seed, until: prayer.until };
      else delete p.prayerWood;
    }
  }
}
const finishedHomes = (s: State) =>
  s.sites.filter((b) => b.kind === "Maison" && b.built === 1);
const homeCapacity = (homes: Site[]) =>
  homes.reduce((total, h) => total + 4 + Math.floor((h.tier - 1) * 1.5), 0);
const buildThreshold = (capacity: number) => capacity - 3;
const developmentReady = (s: State) =>
  s.people.length > 0 &&
  s.wood >= BUILD_MATERIALS.wood &&
  s.stone >= BUILD_MATERIALS.stone &&
  !s.sites.some((b) => house(b) && b.built < 1);

function nextDevelopment(s: State, homes: number) {
  const fieldPending = s.level >= 2 && !s.sites.some((b) => b.kind === "Champ");
  const harborPlan = fieldPending && s.harborFirst === true;
  const fourthHouse = harborPlan && s.level === 2 && homes === 3;
  const kind = fourthHouse
    ? "Maison"
    : !harborPlan &&
        s.level >= 3 &&
        !s.sites.some((b) => b.kind === "Sanctuaire")
      ? "Sanctuaire"
      : fieldPending
        ? "Champ"
        : "Maison";
  return { kind, fourthHouse } as const;
}

/** Present the actual population threshold when nothing else should start first. */
export function housingPopulationWait(s: State) {
  if (
    s.level < 3 || s.level >= 5 ||
    !developmentReady(s) ||
    s.food <= s.people.length * 2 ||
    s.dry ||
    s.sites.some((b) => b.stock >= 0 && b.fire > 0)
  )
    return;
  const homes = finishedHomes(s);
  const { kind, fourthHouse } = nextDevelopment(s, homes.length);
  if (
    homes.length >= 6 || kind !== "Maison" || fourthHouse ||
    homes.some((h) => h.tier < s.level)
  )
    return;
  const required = buildThreshold(homeCapacity(homes));
  const people = s.people.length;
  if (people < required) return { people, required };
}

function develop(s: State) {
  const homes = finishedHomes(s);
  const level = Math.min(5, homes.length - 1);
  const capacity = homeCapacity(homes);
  if (level > s.level) {
    s.level = level;
    note(s, levels[level - 1] + " · Niveau " + level);
  }
  if (
    s.people.length &&
    s.people.length < Math.min(60, capacity) &&
    s.food > s.people.length * 2 &&
    s.t >= s.birth &&
    (s.recovery ?? 0) <= s.t &&
    !s.dry
  ) {
    populate(s, 1);
    const boosted = s.people.some((p) => p.bless > 0);
    s.birth = s.t + (boosted ? 245 : 350) + (s.dry ? 180 : 0);
    s.food -= 3;
    note(s, s.people.at(-1)!.name + " est né(e) !");
  }
  if (!developmentReady(s)) return;
  const { kind, fourthHouse } = nextDevelopment(s, homes.length);
  if (
    kind === "Maison" &&
    (homes.length >= 6 || (!fourthHouse && s.people.length < buildThreshold(capacity)))
  ) {
    const b = homes.find((h) => h.tier < s.level);
    if (!b) return;
    b.tier++;
    b.built = 0.4;
  } else {
    for (let i = 0; i < 120; i++) {
      // Two loose groups flank the central meadow. Keep the beach approach open.
      const [u, v] =
        kind === "Champ"
          ? [4.9, 3.8]
          : kind === "Sanctuaire"
            ? [-4.8, 3.6]
            : [
                [-4.9, -1.3],
                [5, -0.35],
                [-2.25, 2.95],
                [2.25, 2.6],
              ][homes.length - 2];
      const x = u + (random(s) - 0.5) * 0.6,
        z = v + (random(s) - 0.5) * 0.88;
      if (
        height(s.seed, x, z) < 0.55 ||
        height(s.seed, x, z) > 2.2 ||
        s.sites.some((b) => house(b) && dist(b, { x, z }) < 2.1)
      )
        continue;
      for (const b of s.sites)
        if (dist(b, { x, z }) < 1.25) {
          b.stock = -999;
          b.fire = 0;
        }
      add(s, kind, x, z, 0.05);
      if (kind === "Champ") delete s.harborFirst;
      s.wood -= BUILD_MATERIALS.wood;
      s.stone -= BUILD_MATERIALS.stone;
      return;
    }
    return;
  }
  s.wood -= BUILD_MATERIALS.wood;
  s.stone -= BUILD_MATERIALS.stone;
}
export function tick(s: State, fx: (i: number, q: Point) => void = () => {}) {
  s.t++;
  activeHarvestPriority(s);
  if (s.woodPrayer && !activeWoodPrayer(s)) {
    if (s.woodPrayer.until === s.t)
      note(s, "Le village n’a pas reçu le bois planté à temps.");
    delete s.woodPrayer;
  }
  if (s.dry) {
    s.dry--;
    if (s.t % 50 === 0)
      s.food = Math.max(0, s.food - Math.ceil(s.people.length * 0.38));
  }
  const f = belief(s);
  s.energy = Math.min(100, s.energy + 0.055 + f * 0.0015);
  s.glory += (f * s.people.length) / 18000;
  for (const b of s.sites) {
    if (b.fire) {
      b.fire--;
      b.built = Math.max(0.01, b.built - 0.008);
      if (b.fire === 40) {
        const c = s.sites.find(
          (c) =>
            c.stock >= 0 &&
            c !== b &&
            c.built === 1 &&
            !c.fire &&
            dist(c, b) < 1.65 &&
            c.kind === "Arbre",
        );
        if (c) c.fire = 75;
      }
      if (!b.fire) {
        if (!house(b)) b.stock = 0;
        else {
          b.ruinsUntil = s.t + 180;
          s.food = Math.floor(s.food * 0.65);
          note(s, b.kind + " en ruines · vivres perdus");
        }
      }
    }
    if (!house(b) && b.stock >= 0 && !b.fire) {
      b.stock = Math.min(12, b.stock + (s.dry ? 0.001 : 0.009));
      if (b.stock >= 1) b.built = 1;
    }
    if (b.kind === "Champ" && b.built === 1 && !s.dry && s.t % 90 === 0)
      s.food += 3;
  }
  const buildings = s.sites.filter(
    (b) => house(b) && b.kind !== "Champ" && b.built === 1,
  );
  for (const p of s.people) work(s, p, buildings);
  if (s.t % 10 === 0) {
    const cap = storageCapacity(s);
    s.wood = Math.min(s.wood, cap);
    s.stone = Math.min(s.stone, cap);
    s.food = Math.min(s.food, cap * 2);
    s.people = s.people.filter((p) => {
      if (p.hunger < 110) return true;
      note(s, p.name + " a disparu.");
      return false;
    });
    develop(s);
  }
  if (s.t >= s.event) {
    s.event = s.t + 550 + Math.floor(random(s) * 450);
    const i = Math.floor(random(s) * 5),
      targets = s.sites.filter(
        (b) => b.stock >= 0 && b.kind !== "Roche" && b.built === 1,
      ),
      q = targets[Math.floor(random(s) * targets.length)] ?? s.sites[0];
    if (i === 0) s.dry = 540;
    if (i === 1 || i === 2) {
      effect(s, 4, q);
      fx(4, q);
      if (i === 1) {
        s.dry = 0;
        fx(0, q);
      }
    }
    if (i === 3) s.food = Math.floor(s.food * 0.45);
    if (i === 4) {
      s.food += 30;
      s.birth = Math.max(s.t, s.recovery ?? 0);
    }
    note(
      s,
      [
        "Sécheresse · Invoquez la pluie",
        "Orage sur les hauteurs",
        "Incendie !",
        "Pénurie de vivres",
        "Récolte abondante",
      ][i],
    );
  }
}
