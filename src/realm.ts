import { random, type Point, dist } from "./world.ts";
import {
  localLife,
  cinderField,
  townFor,
  developTown,
  settlement,
  localSeed,
  settlementGrowthLimit,
} from "./settlement.ts";
import { costs, effect, note, unlock, type State, type Person } from "./sim.ts";
import { UNKNOWN_VOYAGE, verdictTick } from "./voyage-guide.ts";

export const faithKnownIslands = 6;
export const gods = ["Vous", "Soléa", "Néréos", "Kharos", "Sylva", "Umbra"];
export const temper = [
  "",
  "Pacifique",
  "Explorateur",
  "Conquérant",
  "Protectrice",
  "Rusée",
];
export const flags = [
  0xffd469, 0xff916d, 0x52e6f4, 0xf34a65, 0x95e575, 0xd593ff,
];
export const ranks = [
  "Royaume",
  "Puissance maritime",
  "Empire",
  "Empire divin",
  "Panthéon",
];
export const biomes = [
  "Capitale",
  "Forêt",
  "Prairie",
  "Massif",
  "Lagon",
  "Volcan",
  "Désert",
  "Glacier",
  "Sanctuaire",
  "Île céleste",
];
export const cargo = [
  "",
  "12 bois et 3 or",
  "16 vivres et 3 or",
  "10 pierres et 4 or",
  "8 or",
  "6 pierres et 4 or",
  "10 or",
  "6 bois, 6 pierres et 5 or",
  "25 ferveur et 3 or",
  "20 ferveur et 8 or",
];
export const CAPITAL_NAME = "Auréa";
const names = [
  CAPITAL_NAME,
  "Sylve",
  "Miel",
  "Falaises",
  "Azur",
  "Cendre",
  "Ocre",
  "Givre",
  "Opale",
  "Astrée",
];
export type Land = Point & {
  town?: State;
  workshop?: boolean;
  charterGod?: number;
  id: number;
  kind: number;
  name: string;
  owner: number;
  known: boolean;
  pop: number;
  fort: number;
  faith: number;
  loyalty: number;
  shield: number;
  route: boolean;
  crisis: number;
};
type Mission =
  "explore" | "colonize" | "attack" | "trade" | "raid" | "resupply" | "support";
type Detachment = {
  home: number;
  assaultStart: number;
  crew: Person[];
  returning?: true;
};
export const SUPPORT_CREW = 3;
const supportFood = 6;
const supportPerPerson = 2;
const maxDetachments = 2;
export type Fleet = {
  founders?: Person[];
  welcomeCargo?: true;
  comptoir?: true;
  sovereignty?: number;
  detachment?: Detachment;
  intervention?: "grace" | "surge";
  invoked?: number;
  from: number;
  to: number;
  god: number;
  mission: Mission;
  start: number;
  arrival: number;
  end: number;
  strength: number;
  boost: number;
};
export const victoryPaths = ["Territoire", "Foi", "Diplomatie", "Commerce", "Divinité"] as const;
export type VictoryPath = (typeof victoryPaths)[number];
export const isVictoryPath = (value: unknown): value is VictoryPath =>
  victoryPaths.some((path) => path === value);
export type Realm = {
  goalPath?: VictoryPath;
  war: boolean;
  time: number;
  rng: number;
  lands: Land[];
  ships: Fleet[];
  pacts: number[];
  firstFoundationSent?: boolean;
  landingPriority?: {
    land: number;
    recognizedAt: number;
    cap?: number;
    until?: number;
  } | null;
  gold: number;
  earned: number;
  history: string[];
  next: number;
  peace: number;
  tide: number;
  rituals: number;
  rank: number;
  victories: string[];
  legacy: number;
  energy: number[];
  cooldown: number;
  welcomeCrate?: "underway" | "delivered" | "cancelled";
  comptoir?: { land: number; owner: number; opened: number; until: number };
  comptoirClosure?: { land: number; reason: ComptoirClosure; lostCargo: boolean };
  comptoirUsed?: true;
  shieldReady?: number;
  pressure?: number;
  relaxAt?: number;
};
const welcomeLoad = { wood: 4, stone: 2 } as const;
export const WELCOME_LOAD_LABEL = `+${welcomeLoad.wood} bois, +${welcomeLoad.stone} pierres`;
export const WELCOME_DELIVERED =
  "Caisse de bienvenue reçue au port · " + WELCOME_LOAD_LABEL;
export const WELCOME_CANCELLED =
  "Caisse de bienvenue annulée · port inaccessible";
const welcomeInfluence = 60;
const offeringInfluence = 25;
const channelWidth = 8.44;
const archipelagoShapes = [
  [
    [-4, 12.3],
    [11.1, 3.4],
    [12.1, -6.9],
    [7.6, 12.5],
    [3.8, -9.2],
    [-8.8, 2],
    [-13.2, -5.6],
    [-5.3, -9.5],
  ],
  [
    [-6.3, -10.7],
    [4.9, 11.1],
    [-13.4, -4.6],
    [6, -13.1],
    [14, -4],
    [13.2, 5.2],
    [-8.8, 12],
    [-8.9, 3.2],
  ],
  [
    [2.4, -9.5],
    [10.5, 6.8],
    [-13.3, 6],
    [-6.5, -10.6],
    [10.8, -4],
    [3, 13.6],
    [-7.7, 13.1],
    [-12.9, -3.7],
  ],
] as const;
function archipelago(seed: number): Point[] {
  const shape = { rng: (seed ^ 0xea70901d) >>> 0 };
  const full = 2 * Math.PI;
  const pattern =
    archipelagoShapes[Math.floor(random(shape) * archipelagoShapes.length)];
  const turn = (Math.floor(random(shape) * 4) * Math.PI) / 2;
  const mirror = random(shape) < 0.5 ? -1 : 1;
  // Deform shoreline groups, not grid cells. Accept the transformation
  // only when the chart fits and the sea between islands stays navigable.
  for (let attempt = 0; attempt < 48; attempt++) {
    const angle = turn + (random(shape) - 0.5) * 0.22;
    const c = Math.cos(angle),
      d = Math.sin(angle);
    const places = pattern.map(([u, v]) => {
      const px = u + (random(shape) - 0.5) * 1.1;
      const pz = v + (random(shape) - 0.5) * 1.1;
      return { x: mirror * (px * c - pz * d), z: px * d + pz * c };
    });
    if (
      places.slice(0, 2).some((p) => Math.hypot(p.x, p.z) > 14) ||
      Math.hypot(places[2].x, places[2].z) < 11.3 ||
      places.some(
        (p, i) =>
          Math.max(Math.abs(p.x), Math.abs(p.z)) >= 14.15 ||
          Math.hypot(p.x, p.z) < channelWidth ||
          places.slice(0, i).some((other) => dist(p, other) < channelWidth),
      )
    )
      continue;
    const angles = places
      .map((p) => Math.atan2(p.z, p.x))
      .sort((a, b) => a - b);
    const gaps = angles.map((angle, i) =>
      i === 0 ? angle + full - angles[7] : angle - angles[i - 1],
    );
    if (Math.max(...gaps) - Math.min(...gaps) < 0.36) continue;
    return [{ x: 0, z: 0 }, ...places];
  }
  // The unperturbed, hand-shaped layouts obey the same limits.
  return [{ x: 0, z: 0 }, ...pattern.map(([x, z]) => ({ x, z }))];
}

/** Backfill the seeded chart only for complete pre-archipelago grids.
 * Identity, island state and vessels keep their existing IDs and times. */
function upgradeLegacyChart(r: Realm, seed: number) {
  const lands = r.lands.slice(0, 9);
  if (lands[0].x !== 0 || lands[0].z !== 0) return;
  const cells = new Set<string>();
  for (const { x, z } of lands) {
    const col = Math.round(x / 10),
      row = Math.round(z / 10);
    if (
      Math.abs(col) > 1 ||
      Math.abs(row) > 1 ||
      Math.abs(x - col * 10) > 0.8 ||
      Math.abs(z - row * 10) > 0.8
    )
      return;
    cells.add(`${col},${row}`);
  }
  if (cells.size !== 9) return;
  const coords = archipelago(seed);
  for (const [i, land] of lands.entries()) {
    land.x = coords[i].x;
    land.z = coords[i].z;
  }
}

function skyIslandSite(lands: readonly Point[]): Point {
  let best: Point = { x: 5, z: 5 },
    clearance = -1;
  // Keep the new shore and its marker inside the chart's safe bounds.
  for (let x = -13.5; x <= 13.5; x += 0.5)
    for (let z = -11.5; z <= 11.5; z += 0.5) {
      const point = { x, z };
      const distance = Math.min(...lands.map((land) => dist(land, point)));
      if (distance > clearance) {
        best = point;
        clearance = distance;
      }
    }
  return best;
}

export function upgradeSavedChart(r: Realm, seed: number) {
  upgradeLegacyChart(r, seed);
  const sky = r.lands[9];
  // The earlier miracle always spawned Astrée at these coordinates.
  if (sky?.kind === 9 && sky.x === 5 && sky.z === 5)
    Object.assign(sky, skyIslandSite(r.lands.slice(0, 9)));
}

const initiallyKnown = (id: number) => [0, 1, 3, 5].includes(id);
export const hasFirstReconnaissance = (r: Realm) =>
  r.lands.some((port) => port.known && !initiallyKnown(port.id));

export function generate(seed: number, legacy = 0): Realm {
  const r: Realm = {
    war: false,
    time: 0,
    rng: (seed ^ 0x51fa72) >>> 0,
    lands: [],
    ships: [],
    gold: 40 + 10 * legacy,
    earned: 0,
    history: ["Le port est ouvert. Explorez les îles voilées."],
    next: 750,
    peace: 0,
    tide: 0,
    rituals: 0,
    rank: 5,
    pacts: [],
    victories: [],
    legacy,
    firstFoundationSent: false,
    energy: gods.map(() => 60),
    cooldown: 0,
  };
  const pool = [1, 2, 3, 4, 5, 6, 7, 8];
  const owners = [0, -1, -1, 1, 2, 3, 4, 5, -1];
  const coords = archipelago(seed);
  // Keep the historical stream for biomes, populations and rival turns.
  // The new shoreline chart uses an independent seeded stream.
  random(r);
  random(r);
  for (const [id, { x, z }] of coords.entries()) {
    const kind = id
      ? pool.splice(Math.floor(random(r) * pool.length), 1)[0]
      : 0;
    const owner = owners[id];
    if (id) {
      random(r);
      random(r);
    }
    r.lands.push({
      id,
      x,
      z,
      name: names[kind],
      kind,
      owner,
      known: initiallyKnown(id),
      pop: owner < 0 ? 0 : 14 + Math.floor(random(r) * 12),
      fort: owner === 3 ? 2 : 1,
      faith: owner === 0 ? 100 : owner === 1 ? 35 : 0,
      loyalty: 100,
      shield: 0,
      route: false,
      crisis: 0,
    });
  }
  return r;
}
export function realm(s: State) {
  if (!s.realm) {
    s.realm = generate(s.seed, s.legacy);
    s.realm.lands[0].pop = s.people.length;
  }
  for (const l of s.realm.lands) if (l.id && l.owner >= 0) townFor(s.seed, l);
  return s.realm;
}
const owned = (r: Realm) => r.lands.filter((l) => l.owner === 0);
const allied = (r: Realm, l: Land) => r.pacts.includes(l.owner);
export function totals(r: Realm) {
  const population = r.lands.reduce((a, l) => a + l.pop, 0);
  const believers = r.lands.reduce((a, l) => a + l.pop * l.faith, 0);
  const allies = r.lands.filter((l) => allied(r, l)).length;
  const colonies = owned(r).length;
  const routes = r.lands.filter((l) => l.route).length;
  return {
    population,
    belief: population ? Math.floor(believers / population) : 0,
    allies,
    colonies,
    routes,
    reach: colonies + allies,
  };
}
function news(r: Realm, msg: string) {
  r.history.unshift(msg);
  if (r.history.length > 14) r.history.pop();
}
function receivingPortOpen(s: State, r: Realm) {
  return s.level >= 3 && s.people.length > 0 && r.lands[0].owner === 0;
}
export function offersWelcomeCargo(s: State, r: Realm, from: Land) {
  return (
    s.level === 3 &&
    !r.welcomeCrate &&
    from.known &&
    from.owner > 0 &&
    from.faith < welcomeInfluence &&
    from.faith + offeringInfluence >= welcomeInfluence &&
    receivingPortOpen(s, r)
  );
}
const foundingPrice = { wood: 18, food: 24, stone: 6 } as const;
const landingPriorityWindow = 600;
const landingPriorityCap = 900;
const reconnaissanceLifetime = 7200;

const recognitionEnd = (p: NonNullable<Realm["landingPriority"]>) =>
  p.recognizedAt + reconnaissanceLifetime;
const landingDeadline = (p: NonNullable<Realm["landingPriority"]>) =>
  p.until ?? p.cap ?? recognitionEnd(p);

export function sanitizeLandingPriority(r: Realm) {
  const p = r.landingPriority;
  if (p === undefined || p === null) return;
  const land = r.lands[p.land];
  if (
    !Number.isSafeInteger(p.land) ||
    !Number.isSafeInteger(p.recognizedAt) ||
    p.recognizedAt < 0 ||
    p.recognizedAt > r.time ||
    recognitionEnd(p) <= r.time ||
    p.land <= 1 ||
    !land?.known ||
    land.owner !== -1 ||
    (p.cap !== undefined &&
      (!Number.isSafeInteger(p.cap) ||
        p.cap <= r.time ||
        p.cap > r.time + landingPriorityCap ||
        p.cap > recognitionEnd(p))) ||
    (p.until !== undefined &&
      (!Number.isSafeInteger(p.until) ||
        p.cap === undefined ||
        p.until > p.cap ||
        p.until <= r.time ||
        p.until > r.time + landingPriorityWindow))
  )
    r.landingPriority = null;
}

const comptoirClosures = ["finished", "cancelled", "raid", "hostilities", "trust", "port"] as const;
type ComptoirClosure = (typeof comptoirClosures)[number];

const comptoirTrust = 60;
const comptoirCrates = 4;
const tradeCadence = 200;

const wholeSeaSecond = (ticks: number) => 10 * Math.ceil(ticks / 10);
const nextTradeDeparture = (time: number) =>
  tradeCadence * (Math.floor(time / tradeCadence) + 1);

/** A foreign harbour never gets Auréa’s own Marées speed bonus. */
function comptoirWindow(r: Realm, from: Land, opened: number) {
  const first = wholeSeaSecond(
    nextTradeDeparture(opened) + crossingTicks(r, from.id, 0),
  );
  return { first, last: first + (comptoirCrates - 1) * tradeCadence };
}

// A commercial concession does not confer an alliance nor control. An
// unrelated war does not sever it. Do not send a seller into a blockaded port.
function comptoirPortReason(r: Realm, l: Land, owner = l.owner) {
  if (
    !l.id || !l.known || l.owner !== owner || owner <= 0 ||
    owner >= gods.length || l.route || allied(r,l)
  ) return "Port ou propriétaire changé";
  if (l.faith < comptoirTrust) return "Moins de 60 % d’influence";
  if (r.ships.some(f => hostile(f) && f.to === l.id))
    return "Port menacé par un raid";
  if (r.ships.some(f => hostile(f) &&
    ((f.god === 0 && r.lands[f.to]?.owner === owner) ||
      (f.god === owner && r.lands[f.to]?.owner === 0))))
    return "Hostilités avec " + gods[owner];
  return "";
}

function comptoirTerms(s: State, r: Realm, l: Land, owner = l.owner) {
  return s.level < 4 ? "Village niveau 4" : !receivingPortOpen(s,r)
    ? "Port d’Auréa fermé" : comptoirPortReason(r,l,owner);
}

function comptoirClosureFor(reason: string | undefined): ComptoirClosure {
  if (reason === "Port menacé par un raid") return "raid";
  if (reason?.startsWith("Hostilités avec ")) return "hostilities";
  if (reason === "Moins de 60 % d’influence") return "trust";
  return "port";
}

function closeComptoir(r: Realm, reason: ComptoirClosure) {
  const land = r.comptoir?.land;
  if (land !== undefined && r.lands[land]?.known)
    r.comptoirClosure = { land, reason, lostCargo: r.ships.some(f => f.comptoir === true) };
  delete r.comptoir;
  r.ships = r.ships.filter(f => f.comptoir !== true);
}

/** Invalid/stale data cancels only the optional concession, not the save. */
export function sanitizeComptoir(s: State, r: Realm) {
  const closed = r.comptoirClosure;
  if (closed && (!Number.isSafeInteger(closed.land) || !r.lands[closed.land]?.known ||
      !comptoirClosures.includes(closed.reason) || typeof closed.lostCargo !== "boolean"))
    delete r.comptoirClosure;
  const c = r.comptoir;
  const host = c && Number.isSafeInteger(c.land) && r.lands[c.land];
  const obstacle = c && host && comptoirTerms(s,r,host,c.owner);
  if (c || r.comptoirClosure) r.comptoirUsed = true;
  if (!host || !c || !Number.isSafeInteger(c.owner) || !Number.isSafeInteger(c.opened) ||
    !Number.isSafeInteger(c.until) || c.opened < 0 || c.opened > r.time ||
    c.until <= r.time || obstacle ||
    c.until !== comptoirWindow(r,host,c.opened).last + 1) {
    if (c || r.ships.some(f => f.comptoir === true)) closeComptoir(r,
      c && !obstacle && c.until <= r.time ? "finished" : comptoirClosureFor(obstacle || undefined));
    return;
  }
  const inFlight = r.ships.filter(f => f.comptoir === true);
  if (!inFlight.length) return;
  if (inFlight.length > 1 || inFlight.some(f => f.mission !== "trade" ||
    f.from !== c.land || f.to !== 0 || f.god !== c.owner || f.welcomeCargo ||
    f.start <= c.opened || f.start > r.time || f.start % tradeCadence ||
    f.end !== f.arrival || f.arrival !== f.start + crossingTicks(r,host.id,0) ||
    wholeSeaSecond(f.end) >= c.until))
    closeComptoir(r,"port");
}

/** Pure data for the current host’s panel and for the capital, independent of routes. */
export function comptoirStatus(r: Realm, islandId?: number) {
  const c = r.comptoir;
  if (!c || (islandId && islandId !== c.land)) return;
  const host = r.lands[c.land];
  if (!host?.known) return;
  const reason = comptoirPortReason(r, host, c.owner);
  const last = c.until - 1;
  if (reason) return {host, last, reason, next: 0, left: 0};
  const fleet = r.ships.find(f => f.comptoir === true && f.from === host.id);
  const next = fleet ? wholeSeaSecond(fleet.end) : comptoirWindow(r,host,r.time).first;
  const left = next <= last ? 1 + Math.floor((last - next) / tradeCadence) : 0;
  return {host, last, reason, next: left ? next : 0, left};
}

function navalBusy(r: Realm, id: number) {
  return r.ships.some((f) => f.to === id && f.mission !== "trade");
}

function foundingBlock(s: State, r: Realm, busy: boolean) {
  if (busy) return "Navire en route";
  if (s.level < 3) return "Village niveau 3";
  if (
    s.level === 3 &&
    (r.lands.some((port) => port.id && port.owner === 0) ||
      r.ships.some((fleet) => fleet.god === 0 && fleet.mission === "colonize"))
  )
    return "Autres colonies au niveau 4";
  if (s.level === 3 && !hasFirstReconnaissance(r))
    return "Première reconnaissance nécessaire";
  return s.people.length < 12 ? "12 habitants requis" : "";
}

function canPayFounding(s: State, r: Realm, id: number) {
  return (
    !foundingBlock(s, r, navalBusy(r, id)) &&
    s.wood >= foundingPrice.wood &&
    s.food >= foundingPrice.food &&
    s.stone >= foundingPrice.stone
  );
}

// A manifest is a preview in this document, not another inventory/save slot.
// The colonisation boat continues to carry the five original Person objects.
export type FoundingCrew = Readonly<{
  plan: "keep" | "send";
  island: number;
  crew: readonly Person[];
  blessed: number;
}>;
export function foundingCrews(
  s: State,
  id: number,
): { send: FoundingCrew; keep: FoundingCrew } | undefined {
  const r = s.realm, l = r?.lands[id];
  if (!r || !l?.known || !l.id || l.owner !== -1 ||
      (s.level !== 3 && s.level !== 4) || s.turningPoint ||
      r.firstFoundationSent || r.victories.length ||
      // Old saves had no first-departure flag. A consumed/expired reservation
      // is ambiguous: leave the old manifest alone rather than invent a first.
      (r.firstFoundationSent === undefined && r.landingPriority === null) ||
      r.lands.some(port => port.id && port.owner === 0) ||
      r.ships.some(f => f.god === 0 && f.mission === "colonize") ||
      !canPayFounding(s,r,id)) return;
  const blessed = s.people.filter(p => p.bless > 0).length;
  if (!blessed || blessed === s.people.length) return;
  const make = (plan: FoundingCrew["plan"]): FoundingCrew => {
    const indices = s.people.map((p,i) => ({ i, b: Number(p.bless > 0) }))
      .sort((a,b) => (plan === "send" ? b.b-a.b : a.b-b.b) || b.i-a.i)
      .slice(0,5).map(entry => entry.i);
    const crew = s.people.filter((_,i) => indices.includes(i));
    return { plan, island: id, crew, blessed: crew.filter(p => p.bless > 0).length };
  };
  const send = make("send"), keep = make("keep");
  if (send.blessed !== keep.blessed) return { send, keep };
}

function manifestStillAvailable(s: State, id: number, picked: FoundingCrew) {
  const fresh = foundingCrews(s,id)?.[picked.plan];
  return picked.island === id && !!fresh && fresh.blessed === picked.blessed &&
    picked.crew.length === 5 && fresh.crew.every((p,i) => p === picked.crew[i]);
}

function advanceLandingPriority(s: State, r: Realm) {
  sanitizeLandingPriority(r);
  const p = r.landingPriority;
  if (!p || s.level < 4) return;
  p.cap ??= Math.min(r.time + landingPriorityCap, recognitionEnd(p));
  if (p.until === undefined && canPayFounding(s, r, p.land))
    p.until = Math.min(p.cap, r.time + landingPriorityWindow);
}

export function firstLandingPriorityCountdown(s: State) {
  const r = s.realm;
  const p = r?.landingPriority;
  if (!r || !p) return;
  const land = r.lands[p.land];
  const date = landingDeadline(p);
  if (
    !land?.known ||
    land.owner !== -1 ||
    p.cap === undefined ||
    date <= r.time
  )
    return;
  return { land, ticks: date - r.time, payable: canPayFounding(s, r, p.land) };
}

export function firstLandingPriorityText(s: State, id: number) {
  const r = s.realm;
  const p = r?.landingPriority;
  const land = r?.lands[id];
  if (!r || p?.land !== id || !land?.known || land.owner !== -1) return;
  const date = landingDeadline(p);
  if (date <= r.time) return;
  const left = Math.ceil((date - r.time) / 10);
  const duration =
    left > 60
      ? Math.floor(left / 60) +
        " min" +
        (left % 60 ? " " + (left % 60) + " s" : "")
      : left + " s";
  if (p.cap === undefined)
    return "Priorité de fondation · expire dans " + duration + ".";
  return p.until === undefined
    ? "Prépare ta fondation · priorité " + duration + " maximum."
    : "Priorité de fondation · " + duration + ".";
}

const reliefFood = 16;
const defensiveReinforce = 18;
const shieldDuration = 600;
export const colonyRecoveryStock = (population: number) =>
  2 * Math.max(1, population);

function updateFoodShortage(r: Realm, l: Land) {
  const town = l.town;
  if (!town || l.owner !== 0 || !l.id) return;
  if (l.crisis) {
    if (town.food >= colonyRecoveryStock(l.pop)) {
      l.crisis = 0;
      news(r, l.name + " · Réserves rétablies.");
    }
  } else if (town.food < Math.max(1, l.pop)) {
    l.crisis = 1;
    news(
      r,
      l.name +
        " · Pénurie : " +
        town.food +
        " vivres pour " +
        l.pop +
        " habitants.",
    );
  }
}
export const hostile = (f: Fleet) =>
  f.mission === "raid" || f.mission === "attack";
/** Align a pact's warning with the exact fleets the ceasefire will remove. */
export function pactCancelsFleet(r: Realm, f: Fleet, rival: number) {
  return (
    hostile(f) &&
    ((f.god === rival && r.lands[f.to].owner === 0) ||
      (f.god === 0 && r.lands[f.to].owner === rival))
  );
}
/** A known port can sell a route even while a raid contests its title. */
export function routeOpeningRisk(r: Realm, l: Land, fleet?: Fleet) {
  if (
    !fleet || !l.known || !l.id || l.route ||
    !(l.owner === 0 || allied(r, l)) ||
    fleet.to !== l.id || fleet.mission !== "raid" ||
    fleet.god <= 0 || fleet.god === l.owner ||
    (l.owner === 0 && r.pacts.includes(fleet.god)) ||
    fleet.start > r.time || verdictTick(fleet) <= r.time ||
    !r.ships.includes(fleet)
  ) return;
  return { cargo: cargo[l.kind], atRisk: !resistance(l, r, fleet).repelled };
}
export function warning(r: Realm) {
  return r.ships.find((f) => f.mission === "raid" && r.lands[f.to].owner === 0);
}
export function defense(l: Land, r: Realm) {
  return (
    8 +
    Math.floor(l.pop * 0.55) +
    l.fort * (l.owner === 0 && l.id ? 10 : 7) +
    (l.owner === 4 ? 6 : 0) +
    (l.owner === 0
      ? 2 * r.pacts.filter((g) => r.lands.some((a) => a.owner === g)).length
      : 0)
  );
}
function reinforces(
  support: Fleet,
  assault: Pick<Fleet, "to" | "start">,
): support is Fleet & { detachment: Detachment } {
  return (
    support.mission === "support" &&
    !!support.detachment &&
    !support.detachment.returning &&
    support.to === assault.to &&
    support.detachment.assaultStart === assault.start
  );
}
function stillOffersSupport(
  r: Realm,
  support: Fleet & { detachment: Detachment },
) {
  const home = r.lands[support.detachment.home];
  return home?.owner === support.god && (support.god === 0 || allied(r, home));
}

export function resistance(l: Land, r: Realm, f: Fleet) {
  const bonus =
    f.intervention === "grace" ? 7 : f.intervention === "surge" ? 18 : 0;
  let arrived = 0;
  let pending = 0;
  const support: Fleet[] = [];
  if (f.god === 0 && f.mission === "attack")
    for (const ship of r.ships) {
      if (
        !reinforces(ship, f) ||
        ship.arrival > f.end ||
        !stillOffersSupport(r, ship)
      )
        continue;
      support.push(ship);
      const power = ship.detachment.crew.length * supportPerPerson;
      if (ship.arrival <= r.time) arrived += power;
      else pending += power;
    }
  const base = f.strength + f.boost + (f.god === 0 ? bonus : 0);
  const force = Math.max(0, base + arrived);
  const guard = defense(l, r) + (l.owner === 0 ? bonus : 0);
  const protectedUntilEnd = l.shield > verdictTick(f);
  return {
    force,
    projectedForce: Math.max(0, base + arrived + pending),
    support,
    guard,
    protectedUntilEnd,
    repelled: protectedUntilEnd || force <= guard,
  };
}
// Read the same orders as the buttons; preview their effects without acting.
export function colonyDefenseAdvice(
  l: Land,
  r: Realm,
  f: Fleet,
  actions: readonly Order[],
):
  | { action?: "build" | "defend" | "grace" | "shield"; text: string }
  | undefined {
  if (
    !l.id ||
    !l.known ||
    l.owner !== 0 ||
    f.to !== l.id ||
    f.mission !== "raid" ||
    f.god === 0 ||
    r.pacts.includes(f.god) ||
    r.time >= verdictTick(f) ||
    resistance(l, r, f).repelled
  )
    return;

  const available = (id: Order["id"]) =>
    actions.some((a) => a.id === id && !a.reason);
  if (
    available("build") &&
    resistance({ ...l, fort: l.fort + 1 }, r, f).repelled
  )
    return { action: "build", text: "À forces actuelles, un fort suffit." };
  if (
    available("defend") &&
    resistance(l, r, { ...f, boost: f.boost - defensiveReinforce }).repelled
  )
    return {
      action: "defend",
      text: "À forces actuelles, les Renforts suffisent.",
    };
  if (
    available("grace") &&
    resistance(l, r, { ...f, intervention: "grace" }).repelled
  )
    return { action: "grace", text: "À forces actuelles, Grâce suffit." };
  if (
    available("shield") &&
    resistance({ ...l, shield: r.time + shieldDuration }, r, f)
      .protectedUntilEnd
  )
    return { action: "shield", text: "Le Bouclier couvrirait ce raid." };
  if (l.shield > r.time)
    return { text: "Le Bouclier ne couvre pas la fin de ce raid." };
}
// Only report threats the player can already see; this does not change a raid.
export function diplomaticTruceAdvice(
  s: State,
): { port: Land; action: Order } | undefined {
  const r = s.realm;
  if (!r || r.peace > r.time) return;
  const rivals = r.lands.filter((l) => l.owner > 0);
  if (new Set(rivals.map((l) => l.owner)).size !== 2) return;
  const danger = r.ships.find((f) => {
    const port = r.lands[f.to];
    return (
      f.mission === "raid" &&
      f.god > 0 &&
      f.start <= r.time &&
      Math.ceil(f.end / 10) * 10 > r.time &&
      r.lands[f.from]?.known &&
      port?.known &&
      port.owner > 0 &&
      port.owner !== f.god &&
      rivals.filter((l) => l.owner === port.owner).length === 1 &&
      !resistance(port, r, f).repelled
    );
  });
  if (!danger) return;
  const action = orders(s, 0).find((o) => o.id === "peace" && !o.reason);
  if (action) return { port: r.lands[danger.to], action };
}
const assaultTargetPenalty = 30;
const assaultElsewherePenalty = 5;

export function offensiveOrderWarning(r: Realm, target: Land) {
  const localLoss = Math.min(assaultTargetPenalty, Math.max(0, target.faith));
  const otherLoss = r.lands.some(
    (land) => land.known && land.owner > 0 && land !== target && land.faith > 0,
  );
  const mayHaveUnknownLoss = r.lands.some((land) => !land.known);
  const local = localLoss ? "−" + localLoss + " ici" : "";
  const elsewhere =
    otherLoss || mayHaveUnknownLoss
      ? "jusqu’à −" + assaultElsewherePenalty + " ailleurs"
      : "";
  const influence = [local, elsewhere].filter(Boolean).join(" et ");
  return [
    "Départ : " +
      (r.war ? "guerre déjà ouverte" : "guerre ouverte") +
      (influence ? ", influence " + influence : ", aucune influence à perdre") +
      ".",
    "Victoire : les rivaux se fortifient.",
    "Rappel avant l’arrivée : moitié bois/vivres ; n’annule ni la guerre ni la perte d’influence.",
  ].join("\n");
}

export function risk(s: State, l: Land, r: Realm) {
  const diff = might(s) - defense(l, r);
  return diff <= 0
    ? "Échec probable"
    : diff <= 5
      ? "Issue serrée"
      : "Avantage de " + diff;
}
export function might(s: State) {
  return (
    15 +
    Math.min(23, Math.floor(s.people.length * 0.38)) +
    Math.floor(
      s.people.reduce((a, p) => a + p.faith, 0) /
        Math.max(1, s.people.length) /
        9,
    )
  );
}
function crossingTicks(r: Realm, from: number, to: number) {
  const duration = Math.round(45 + dist(r.lands[from], r.lands[to]) * 5);
  return r.lands[from].owner === 0 && r.tide > r.time
    ? Math.floor(duration / 2)
    : duration;
}
function voyageWindow(r: Realm, from: number, to: number, mission: Mission) {
  const arrival = r.time + crossingTicks(r, from, to);
  return {
    start: r.time,
    arrival,
    end: arrival + (mission === "attack" || mission === "raid" ? 100 : 0),
  };
}
function sail(
  r: Realm,
  from: number,
  to: number,
  mission: Mission,
  strength = 0,
) {
  const god = r.lands[from].owner;
  r.ships.push({
    from,
    to,
    mission,
    god,
    ...voyageWindow(r, from, to, mission),
    strength,
    boost: 0,
  });
}
const fasterSupport = (
  a: { home: Land; travel: number },
  b: { home: Land; travel: number },
) => a.travel - b.travel || a.home.id - b.home.id;
function supportOptions(
  r: Realm,
  assault: Pick<Fleet, "to" | "start" | "end">,
) {
  if (
    assault.end <= r.time ||
    r.ships.filter((ship) => reinforces(ship, assault)).length >= maxDetachments
  )
    return [];
  const options = r.lands
    .filter(
      (l) =>
        l.id &&
        l.id !== assault.to &&
        l.known &&
        (l.owner === 0 || allied(r, l)),
    )
    .map((home) => {
      const travel = crossingTicks(r, home.id, assault.to);
      const crew = (home.town?.people ?? [])
        .filter((p) => p.hunger < 75 && !p.fear)
        .slice(0, SUPPORT_CREW);
      const reason =
        r.time + travel > assault.end
          ? "Trop tard"
          : r.ships.some((f) => f.detachment?.home === home.id)
            ? "En mission"
            : r.ships.some((f) => f.to === home.id && hostile(f))
              ? "Port sous attaque"
              : crew.length < SUPPORT_CREW || home.pop < 2 * SUPPORT_CREW
                ? "Habitants indisponibles"
                : (home.town?.food ?? 0) < home.pop + supportFood
                  ? "Vivres locaux insuffisants"
                  : "";
      return { home, travel, crew, reason };
    })
    .sort(fasterSupport);
  // One legible offer from your own ports and one from an ally, if available.
  return [true, false].flatMap((controlled) => {
    const group = options.filter((o) => (o.home.owner === 0) === controlled);
    const option = group.find((o) => !o.reason) ?? group[0];
    return option ? [option] : [];
  });
}
function closestOffensiveSupport(r: Realm, to: number) {
  const [option] = supportOptions(r, {
    to,
    ...voyageWindow(r, 0, to, "attack"),
  })
    .filter((candidate) => !candidate.reason)
    .sort(fasterSupport);
  if (!option) return;
  return {
    id: option.home.id,
    name: option.home.name,
    travel: option.travel,
    inhabitants: SUPPORT_CREW,
    food: supportFood,
    force: SUPPORT_CREW * supportPerPerson,
  };
}
function turnSupport(r: Realm, ship: Fleet) {
  const team = ship.detachment;
  if (!team || team.returning) return;
  const total = ship.arrival - ship.start;
  const elapsed = Math.max(0, Math.min(total, r.time - ship.start));
  // Reverse a ship still at sea at its current position, not at the destination.
  ship.from = ship.to;
  ship.to = team.home;
  ship.start = r.time - (total - elapsed);
  ship.arrival = r.time + Math.max(1, elapsed);
  ship.end = ship.arrival;
  team.returning = true;
}

function diplomaticVictory(r: Realm, prospectiveAlly?: number) {
  const hasPact = (land: Land) =>
    allied(r, land) || land.owner === prospectiveAlly;
  return (
    new Set(r.lands.filter(hasPact).map((land) => land.owner)).size >= 2 &&
    r.lands.every((land) => land.owner <= 0 || hasPact(land))
  );
}

// Rehearsals use the same progress rules, but never offer an Ascension.
const rehearsals = new WeakSet<State>();
export function markRealmRehearsal(s: State) {
  rehearsals.add(s);
}

function progress(s: State, r: Realm) {
  r.lands[0].pop = s.people.length;
  const { belief, colonies, reach, routes } = totals(r);
  if (s.level < 5) return;
  const target = Math.min(10, 4 + reach);
  if (target > r.rank) {
    r.rank = target;
    news(r, "Niveau " + r.rank + " · " + ranks[r.rank - 6]);
  }
  const victories: [VictoryPath, boolean][] = [
    ["Territoire", colonies >= r.lands.length * 0.8],
    [
      "Foi",
      belief >= 80 &&
        r.lands.filter((l) => l.known).length >= faithKnownIslands,
    ],
    ["Diplomatie", diplomaticVictory(r)],
    ["Commerce", routes >= 5 && r.earned >= 360],
    ["Divinité", r.rank === 10 && r.rituals >= 10],
  ];
  for (const [title, ok] of victories)
    if (ok && !r.victories.includes(title)) {
      r.victories.push(title);
      news(
        r,
        "Victoire · " + title +
          (rehearsals.has(s) ? " ! Titre de cet essai." : " ! Ascension disponible."),
      );
    }
}
export type TradeReceipt = Readonly<{
  from: number;
  name: string;
  food: number;
  wood: number;
  stone: number;
  glory: number;
  gold: number;
}>;
type ObserveTrade = (receipt: TradeReceipt) => void;
function route(r: Realm, s: State, l: Land, fromComptoir = false): TradeReceipt {
  const food = l.kind === 2 ? 16 : 0,
    wood = l.kind === 1 ? 12 : l.kind === 7 ? 6 : 0,
    stone = l.kind === 3 ? 10 : l.kind === 5 || l.kind === 7 ? 6 : 0,
    glory = l.kind === 8 ? 25 : l.kind === 9 ? 20 : 0;
  let gold = [0, 3, 3, 4, 8, 4, 10, 5, 3, 8][l.kind];
  s.wood += wood;
  s.food += food;
  s.stone += stone;
  s.glory += glory;
  if (
    l.owner === 0 &&
    l.workshop &&
    l.town &&
    l.town.wood >= 8 &&
    l.town.stone >= 4
  ) {
    l.town.wood -= 8;
    l.town.stone -= 4;
    gold += 5;
  }
  if (!fromComptoir) r.earned += gold;
  r.gold += gold;

  return { from: l.id, name: l.name, food, wood, stone, glory, gold };
}
type ObserveBattleOutcome = (entry: string) => void;
export type ExplorationDiscovery = Readonly<{ id: number; entry: string }>;
type ObserveExploration = (discovery: ExplorationDiscovery) => void;
const sovereignId = (id: number) =>
  Number.isInteger(id) && id > 0 && id < gods.length;

function validCharterRaid(s: State, r: Realm, f: Fleet, god: number) {
  const land = r.lands[f.to];
  return (
    (s.legacy ?? 0) > 0 &&
    s.level >= 5 &&
    f.mission === "raid" &&
    sovereignId(f.god) &&
    f.god !== god &&
    sovereignId(god) &&
    !!land?.id &&
    land.known &&
    land.owner === 0
  );
}
function canHonorCharter(s: State, r: Realm, f: Fleet, god: number) {
  return validCharterRaid(s, r, f, god) &&
    !r.lands.some((port) => port.owner === god || port.charterGod !== undefined);
}

export function sanitizeSovereignty(s: State, r: Realm) {
  for (const l of r.lands)
    if (!l.id || (l.charterGod !== undefined && !sovereignId(l.charterGod)))
      delete l.charterGod;
  const marked = r.ships.filter((f) => f.sovereignty !== undefined);
  for (const f of marked)
    if (
      marked.length !== 1 ||
      !validCharterRaid(s, r, f, f.sovereignty!) ||
      r.lands.some((port) => port.charterGod !== undefined) ||
      f.start > r.time ||
      verdictTick(f) <= r.time ||
      f.boost > -defensiveReinforce
    )
      delete f.sovereignty;
}

function settle(
  s: State,
  r: Realm,
  f: Fleet,
  onTrade?: ObserveTrade,
  onBattle?: ObserveBattleOutcome,
  onExploration?: ObserveExploration,
) {
  const l = r.lands[f.to],
    name = l.name;
  if (f.mission === "support") {
    const team = f.detachment;
    if (!team) return;
    if (!team.returning) turnSupport(r, f);
    else {
      const home = townFor(s.seed, l);
      for (const [i, p] of team.crew.entries())
        home.people.push({
          ...p,
          x: (i - 1) * 0.34,
          z: 6.5,
          job: "Explore",
          target: -1,
          wait: 0,
          fear: 0,
        });
      l.pop = home.people.length;
      news(r, "Renforts rentrés · " + l.name);
    }
    return;
  }
  if (f.mission === "explore") {
    if (l.known) return;
    if (
      f.god === 0 &&
      s.level <= 4 &&
      r.landingPriority === undefined &&
      l.id > 1 &&
      l.owner === -1 &&
      !r.lands.some((port) => port.id && port.owner === 0) &&
      !r.ships.some(
        (boat) =>
          boat.mission === "colonize" && (boat.god === 0 || boat.to === l.id),
      )
    )
      r.landingPriority = { land: l.id, recognizedAt: r.time };
    l.known = true;
    if (l.kind === 5 && l.owner >= 0) townFor(s.seed, l);
    const entry = name + " découverte · " + biomes[l.kind];
    news(r, entry);
    if (f.god === 0) onExploration?.({ id: l.id, entry });
    return;
  }
  if (f.mission === "trade") {
    const port = r.lands[f.from];
    if (f.welcomeCargo === true) {
      if (r.welcomeCrate !== "underway") return;
      if (!receivingPortOpen(s, r) || port.owner !== f.god) {
        r.welcomeCrate = "cancelled";
        const msg =
          WELCOME_CANCELLED +
          " · " +
          (!receivingPortOpen(s, r) ? r.lands[0].name : port.name);
        news(r, msg);
        note(s, msg);
        return;
      }
      r.welcomeCrate = "delivered";
      s.wood += welcomeLoad.wood;
      s.stone += welcomeLoad.stone;
      news(r, WELCOME_DELIVERED);
      note(s, WELCOME_DELIVERED);
      return;
    }
    if (f.comptoir === true) {
      const current = r.comptoir;
      if (current?.land === f.from && current.owner === f.god && r.time < current.until &&
          !comptoirTerms(s,r,port,current.owner) && r.ships.includes(f)) {
        const receipt = route(r,s,port,true);
        onTrade?.(receipt);
      }
      return;
    }
    if (port.route && (port.owner === 0 || allied(r, port))) {
      const receipt = route(r, s, port);
      if (f.to === 0) onTrade?.(receipt);
    }
    return;
  }
  if (f.mission === "resupply") {
    if (l.owner === 0) {
      l.loyalty = Math.min(100, l.loyalty + 40);
      townFor(s.seed, l).food += reliefFood;
      updateFoodShortage(r, l);
      news(
        r,
        name +
          " ravitaillée · +" +
          reliefFood +
          " vivres." +
          (l.crisis ? " Réserves encore basses." : ""),
      );
    }
    return;
  }
  if (f.mission === "colonize") {
    if (l.owner === -1) {
      l.owner = f.god;
      l.pop = 5;
      l.town = settlement(localSeed(s.seed, l.id), l, f.founders);
      l.fort = 0;
      l.loyalty = 90;
      l.faith = f.god === 0 ? 100 : 0;
      if (l.known) news(r, gods[f.god] + " · Colonie fondée sur " + name);
    }
    return;
  }
  if (
    l.owner === f.god ||
    l.owner < 0 ||
    (f.god === 0 && allied(r, l)) ||
    (l.owner === 0 && r.pacts.includes(f.god))
  )
    return;
  const involvesPlayer = f.god === 0 || l.owner === 0;
  const reportBattle = (entry: string) => {
    news(r, entry);
    if (involvesPlayer) onBattle?.(entry);
  };
  const { repelled } = resistance(l, r, f);
  if (repelled) {
    if (f.intervention === "grace" && l.owner === 0 && l.id)
      l.loyalty = Math.min(100, l.loyalty + 20);
    if (l.known)
      reportBattle(
        name +
          (f.god === 0
            ? " · Votre assaut a été repoussé."
            : " · Assaut de " + gods[f.god] + " repoussé."),
      );
    const pledgedGod = f.sovereignty;
    if (
      pledgedGod !== undefined &&
      f.boost <= -defensiveReinforce &&
      canHonorCharter(s, r, f, pledgedGod)
    ) {
      l.owner = l.charterGod = pledgedGod;
      l.route = l.workshop = false;
      l.crisis = 0; // Stop tracking shortages for this no-longer-owned colony.
      if (!r.pacts.includes(pledgedGod)) r.pacts.push(pledgedGod);
      reportBattle(
        name +
          " devient indépendante · Alliance avec " +
          gods[pledgedGod] +
          ".",
      );
    } else if (pledgedGod !== undefined && l.owner === 0 &&
               r.lands.some((port) => port.owner === pledgedGod)) {
      reportBattle("Charte annulée · " + gods[pledgedGod] + " a déjà repris un port. " + name + " reste dans ton royaume.");
    }
    return;
  }
  if (l.id === 0) {
    s.food = Math.floor(s.food * 0.65);
    s.wood = Math.floor(s.wood * 0.65);
    r.gold = Math.floor(r.gold * 0.75);
    reportBattle("Capitale pillée ! Réserves et or perdus.");
    return;
  }
  if (f.god === 0) {
    // Rivals react to rapid expansion. Time and diplomacy ease the pressure.
    r.pressure = Math.min(3, (r.pressure ?? 0) + 1);
    r.relaxAt = r.time + 1200;
    for (const neighbor of r.lands)
      if (neighbor.owner > 0 && neighbor !== l && !allied(r, neighbor))
        neighbor.fort = Math.min(4, neighbor.fort + 1);
  }
  const lost = l.owner === 0;
  l.owner = f.god;
  l.route = false;
  l.loyalty = lost ? 65 : f.intervention === "grace" ? 68 : 48;
  l.workshop = false;
  l.faith = f.god === 0 ? 100 : 15;
  l.fort = Math.max(0, l.fort - 1);
  l.crisis = 0;
  if (l.known)
    reportBattle(
      f.god === 0
        ? name + " passe sous ta bannière."
        : (lost ? "Colonie perdue · " : "") +
            name +
            " passe sous la bannière de " +
            gods[f.god] +
            ".",
    );
}
function rivalTurn(s: State, r: Realm) {
  r.next = r.time + 430 - 65 * (r.pressure ?? 0) + Math.floor(random(r) * 260);
  const rivals = r.lands.filter((l) => l.owner > 0 && r.energy[l.owner] >= 30);
  if (!rivals.length) return;
  const challenger =
    r.war &&
    r.lands.find((l) => l.owner === 3 && !allied(r, l) && r.energy[3] >= 30);
  const origin =
      challenger && random(r) < 0.45
        ? challenger
        : rivals[Math.floor(random(r) * rivals.length)],
    god = origin.owner;
  const free = r.lands.filter(
    (l) =>
      l.owner < 0 &&
      l.id !== 1 &&
      r.landingPriority?.land !== l.id &&
      !r.ships.some((f) => f.to === l.id),
  );
  if (free.length && (god === 2 || random(r) < 0.25)) {
    sail(r, origin.id, free[0].id, "colonize");
    r.energy[god] -= 30;
    return;
  }
  const subjects = owned(r).filter((l) => l.id);
  if (god === 1 || allied(r, origin)) {
    if (origin.route) r.gold += 5;
    if (allied(r, origin) && subjects.length)
      subjects[0].loyalty = Math.min(100, subjects[0].loyalty + 10);
    return;
  }
  if (r.peace > r.time) return;
  const canRaid = s.level >= 5 && (subjects.length > 0 || r.war);
  if (canRaid && god === 5 && subjects.length && random(r) < 0.5) {
    const target = subjects[Math.floor(random(r) * subjects.length)];
    target.loyalty = Math.max(0, target.loyalty - 18);
    r.energy[god] -= 30;
    news(r, "Umbra sème la discorde à " + target.name);
    return;
  }
  const targets = r.lands.filter(
    (l) => l.owner > 0 && l.owner !== god && !allied(r, l),
  );
  const target =
    canRaid && (god === 3 || random(r) < 0.6)
      ? subjects.length && random(r) < 0.8
        ? subjects[Math.floor(random(r) * subjects.length)]
        : r.lands[0]
      : targets[Math.floor(random(r) * targets.length)];
  if (!target || r.ships.some((f) => f.to === target.id && hostile(f))) return;
  r.energy[god] -= 30;
  sail(
    r,
    origin.id,
    target.id,
    "raid",
    25 +
      Math.floor(random(r) * 14) +
      (god === 3 ? 18 : 0) +
      3 * (r.pressure ?? 0),
  );
  if (target.owner === 0) {
    origin.known = true;
    news(r, "⚠ " + gods[god] + " attaque " + target.name + " !");
  }
}
export function advance(
  s: State,
  onTrade?: ObserveTrade,
  onBattle?: ObserveBattleOutcome,
  onExploration?: ObserveExploration,
) {
  const r = s.realm;
  if (!r) return;
  r.time++;
  if (r.comptoir) {
    const {land,owner,until} = r.comptoir;
    const port = r.lands[land];
    const reason = port && comptoirTerms(s,r,port,owner);
    if (!port || r.time >= until || reason) {
      const wasCarrying = r.ships.some(f => f.comptoir);
      closeComptoir(r, reason || !port ? comptoirClosureFor(reason) : "finished");
      if (port?.known) news(r,"Comptoir fermé · " + port.name +
        (reason ? " · " + reason : "") +
        (wasCarrying ? " · Cargaison annulée." : "."));
    }
  }
  localLife(s.seed, r);
  if (r.time % 10 === 0) {
    const assault = r.ships.find((f) => f.god === 0 && f.mission === "attack");
    for (const f of r.ships)
      if (f.detachment && !f.detachment.returning) {
        if (!assault || !reinforces(f, assault) || !stillOffersSupport(r, f))
          turnSupport(r, f);
      }
    for (const f of r.ships)
      if (r.time >= f.end) settle(s, r, f, onTrade, onBattle, onExploration);
    r.ships = r.ships.filter((f) => r.time < f.end);
    advanceLandingPriority(s, r);
    progress(s, r);
    if (r.time >= r.next) rivalTurn(s, r);
  }
  if (r.pressure && r.time >= (r.relaxAt ?? 0)) {
    r.pressure--;
    r.relaxAt = r.time + 1200;
  }
  if (r.time % tradeCadence !== 0) {
    for (const l of r.lands) updateFoodShortage(r, l);
    return;
  }
  r.gold += 2;
  const contract = r.comptoir;
  if (contract) {
    const host = r.lands[contract.land];
    if (host && !comptoirTerms(s,r,host,contract.owner) &&
        !r.ships.some(f => f.comptoir === true) &&
        wholeSeaSecond(r.time + crossingTicks(r,host.id,0)) < contract.until) {
      sail(r,host.id,0,"trade");
      r.ships.at(-1)!.comptoir = true;
    }
  }
  for (let g = 1; g < gods.length; g++)
    r.energy[g] = Math.min(100, r.energy[g] + 14);
  const colonies = owned(r).length - 1;
  for (const l of r.lands) {
    if (!l.id || l.owner === -1) continue;
    const event = developTown(s.seed, l);
    if (event && l.town) {
      l.town.log.unshift(event);
      l.town.log.length = Math.min(5, l.town.log.length);
    }
    if (l.route && (l.owner === 0 || allied(r, l))) sail(r, l.id, 0, "trade");
    if (l.owner !== 0) continue;
    const town = townFor(s.seed, l);
    const upkeep = 2 + Math.floor(l.pop / 10);
    if (s.food >= upkeep) {
      s.food -= upkeep;
      town.food += upkeep;
    }
    updateFoodShortage(r, l);
    // A staffed trading post buys actual food, not an unconditional cure.
    if (
      l.route &&
      l.fort >= 2 &&
      l.crisis &&
      l.loyalty < 75 &&
      r.gold >= 12 &&
      !r.ships.some((f) => f.to === l.id && f.mission === "resupply")
    ) {
      r.gold -= 12;
      town.food += reliefFood;
      l.loyalty += 20;
      updateFoodShortage(r, l);
      news(
        r,
        l.name + " · Secours commercial : +" + reliefFood + " vivres (12 or).",
      );
    }
    const severeShortage = town.food * 2 < l.pop;
    const stability = l.fort + Number(l.route) * 2 - Math.max(1, colonies - 2);
    l.loyalty = Math.min(
      100,
      l.loyalty + (severeShortage ? -18 : stability - (l.crisis ? 8 : 0)),
    );
    if (l.loyalty <= 0) {
      const cause = l.crisis ? "pénurie" : "défiance";
      l.workshop = false;
      l.owner = 1 + Math.floor(random(r) * 5);
      l.faith = 20;
      l.loyalty = 70;
      l.route = false;
      l.crisis = 0;
      news(r, l.name + " · Révolte (" + cause + "). Route fermée.");
    }
  }
}
export type Order = {
  id: string;
  title: string;
  cost: string;
  reason: string;
  detail?: string;
  resourceGap?: readonly string[];
  supportPreview?: () => ReturnType<typeof closestOffensiveSupport>;
  execute: () => string;
};
export function orders(s: State, id: number, founders?: FoundingCrew) {
  const r = realm(s),
    l = r.lands[id],
    items: Order[] = [];
  const target = r.ships.find((f) => f.to === id && hostile(f));
  const busy = navalBusy(r, id);
  const own = l.owner === 0,
    friend = allied(r, l);
  const costNames = {
    food: "vivres",
    wood: "bois",
    stone: "pierres",
    gold: "or",
    energy: "énergie",
    glory: "ferveur",
  };
  type Price = Partial<Record<keyof typeof costNames, number>>;
  function add(
    key: string,
    title: string,
    price: Price,
    action: () => void,
    reason = "",
    localCost?: string,
  ) {
    const coins = Object.keys(price) as (keyof Price)[];
    const cost =
      localCost ?? coins.map((k) => price[k] + " " + costNames[k]).join(" · ");
    const resourceGap: string[] = [];
    for (const k of coins) {
      const have = k === "gold" ? r.gold : k === "glory" ? Math.max(0, s.glory - 85) : s[k];
      const deficit = Math.ceil(price[k]! - have);
      if (deficit <= 0) continue;
      resourceGap.push(deficit + " " + (k === "stone" && deficit === 1 ? "pierre" : costNames[k]));
      if (!reason) reason = k === "glory" ? "Conserver 85 ferveur" : "Manque de " + costNames[k];
    }
    const item: Order = {
      id: key,
      title,
      cost,
      reason,
      ...(resourceGap.length ? {resourceGap} : {}),
      execute: () => {
        if (reason) return reason;
        for (const k of coins)
          if (k === "gold") r.gold -= price[k]!;
          else s[k] -= price[k]!;
        news(
          r,
          key === "explore" && !l.known
            ? UNKNOWN_VOYAGE
            : title + " · " + l.name,
        );
        action();
        progress(s, r);
        return r.history[0];
      },
    };
    items.push(item);
    return item;
  }
  function miracle(
    key: string,
    title: string,
    rank: number,
    energy: number,
    action: () => void,
    blocked = "",
  ) {
    add(
      key,
      title,
      { energy, glory: 30 },
      () => {
        r.cooldown = r.time + 100;
        r.rituals++;
        action();
      },
      r.rank < rank
        ? "Rang " + rank
        : blocked
          ? blocked
          : r.cooldown > r.time
            ? "Recharge " + Math.ceil((r.cooldown - r.time) / 10) + " s"
            : "",
    );
  }
  if (!l.known) {
    const exploration = add(
      "explore",
      "Explorer",
      { wood: 4, food: 4 },
      () => sail(r, 0, id, "explore"),
      busy ? "Navire en route" : "",
    );
    // The full-second civil landing can add at most one second. A stable
    // estimate is easier to read before committing than a flickering number.
    if (!exploration.reason)
      exploration.detail =
        "Traversée ≈ " + Math.ceil(crossingTicks(r, 0, id) / 10) + " s de jeu";
    return items;
  }
  if (l.owner === -1) {
    const founding = add(
      "settle",
      "Fonder une colonie",
      foundingPrice,
      () => {
        sail(r, 0, id, "colonize");
        if (founders) {
          r.ships.at(-1)!.founders = [...founders.crew];
          s.people = s.people.filter(p => !founders.crew.includes(p));
        } else r.ships.at(-1)!.founders = s.people.splice(-5);
        r.firstFoundationSent = true;
        r.landingPriority = null;
      },
      foundingBlock(s, r, busy),
    );
    if (founders) {
      const unavailable = "L’équipage ou le départ a changé. Aucun départ.";
      if (!manifestStillAvailable(s,id,founders)) founding.reason ||= unavailable;
      const payAndSail = founding.execute;
      founding.execute = () => founding.reason ||
        (manifestStillAvailable(s,id,founders) ? payAndSail() : unavailable);
    }
    if (s.level === 3 && !founding.reason)
      founding.detail = "5 habitants partent. Les routes commerciales s’ouvrent au niveau 4.";
    return items;
  }
  const terrace = cinderField(l);
  if (terrace?.ash && l.town) {
    const town = l.town;
    const rainReason = () =>
      !l.known || !terrace.ash
        ? "Champ indisponible"
        : s.level < 3
          ? "Village niveau 3"
          : s.glory < unlock[0]
            ? "Pluie indisponible"
            : r.ships.some((f) => f.to === l.id && hostile(f))
              ? "Raid en cours"
              : s.energy < costs[0] ? "Manque d’énergie" : "";
    items.push({
      id: "cinder-rain",
      title: "Dégager l’ancien champ",
      cost: costs[0] + " énergie",
      reason: rainReason(),
      execute: () => {
        const reason = rainReason();
        if (reason) return reason;
        s.energy -= costs[0];
        effect(town, 0, terrace);
        const entry = "Cendre · La pluie a dégagé l’ancien champ.";
        news(r, entry);
        return entry;
      },
    });
  }
  if (
    target &&
    (own || target.god === 0) &&
    r.time < target.end &&
    !target.intervention &&
    !resistance(l, r, target).protectedUntilEnd
  ) {
    const late = target.end - r.time <= 50;
    add(
      "grace",
      id ? "Grâce · +7 et +20 loyauté si victoire" : "Grâce · +7 défense",
      { energy: 20 },
      () => {
        target.intervention = "grace";
        target.invoked = r.time;
      },
      late ? "Trop tard" : "",
    );
    add(
      "surge",
      "Élan final · +18",
      { energy: 40 },
      () => {
        target.intervention = "surge";
        target.invoked = r.time;
      },
      late ? "" : "Dans " + Math.ceil((target.end - r.time - 50) / 10) + " s",
    );
  }
  if (target?.god === 0 && target.mission === "attack") {
    for (const { home, travel, crew, reason } of supportOptions(r, target))
      add(
        "reinforce-" + home.id,
        "Renfort · " + home.name + " · +" + SUPPORT_CREW * supportPerPerson,
        {},
        () => {
          const town = home.town!;
          town.food -= supportFood;
          town.people = town.people.filter((p) => !crew.includes(p));
          home.pop = town.people.length;
          sail(r, home.id, id, "support");
          const ship = r.ships.at(-1)!;
          ship.detachment = { home: home.id, assaultStart: target.start, crew };
          ship.end = target.end;
        },
        reason,
        SUPPORT_CREW +
          " habitants · " +
          supportFood +
          " vivres locaux · " +
          Math.ceil(travel / 10) +
          " s · défense −" +
          (defense(home, r) -
            defense({ ...home, pop: Math.max(0, home.pop - SUPPORT_CREW) }, r)),
      );
  }
  if (own && target) {
    add(
      "defend",
      "Renforts · −" + defensiveReinforce + " force adverse",
      { stone: 10, food: 12 },
      () => {
        target.boost -= defensiveReinforce;
      },
      resistance(l, r, target).protectedUntilEnd
        ? "Bouclier actif"
        : target.boost < 0
          ? "Déjà renforcée"
          : "",
    );
    const projected = { ...target, boost: target.boost - defensiveReinforce };
    const beneficiary = gods.findIndex((_, god) =>
      canHonorCharter(s, r, target, god),
    );
    if (
      beneficiary > 0 &&
      r.lands.every((port) => port.known) &&
      target.start <= r.time &&
      verdictTick(target) > r.time &&
      !r.ships.some((f) => f.sovereignty !== undefined) &&
      target.boost === 0 &&
      !resistance(l, r, target).repelled &&
      resistance(l, r, projected).repelled
    ) {
      const charter = add(
        "sovereignty",
        "Défendre puis rendre indépendante",
        { stone: 10, food: 12 },
        () => {
          target.boost -= defensiveReinforce;
          target.sovereignty = beneficiary;
        },
      );
      charter.detail =
        "Si le raid est repoussé et si " + gods[beneficiary] + " n’a toujours pas d’île au verdict, " +
        l.name + " devient indépendante et rejoint ton alliance. " +
        "Ses habitants et ses forts ne t’appartiendront plus." +
        (l.route ? " La route commerciale sera fermée." : "") +
        (l.workshop ? " Ton atelier sur l’île sera fermé." : "");
    }
  }
  if (own && id) {
    add(
      "supply",
      "Ravitailler · +16 vivres et +40 loyauté",
      { food: reliefFood },
      () => sail(r, 0, id, "resupply"),
      r.ships.some((f) => f.to === id && f.mission === "resupply")
        ? "En route"
        : !l.crisis && l.loyalty === 100 && townFor(s.seed, l).food >= l.pop
          ? "Loyauté maximale"
          : "",
    );
    const fortification = add(
      "build",
      "Fortifier · +10 défense",
      { stone: 16, wood: 12 },
      () => l.fort++,
      l.fort >= 4 ? "Maximum" : "",
    );
    if (!target && l.fort < 4)
      fortification.detail =
        "Plafond : " +
        settlementGrowthLimit(l.fort) +
        " → " +
        settlementGrowthLimit(l.fort + 1) +
        " hab. · maisons et vivres requis";
  }
  if (own && id && !target) {
    const town = townFor(s.seed, l);
    add(
      "feast",
      "Fête · 12 vivres locaux pour +15 loyauté",
      {},
      () => {
        town.food -= 12;
        l.loyalty = Math.min(100, l.loyalty + 15);
        for (const p of town.people) {
          p.bless = 100;
          p.fatigue = 0;
        }
      },
      town.food < 12 + l.pop
        ? "Préserver les vivres locaux"
        : l.loyalty >= 100
          ? "Loyauté maximale"
          : "",
    );
    if (l.route)
      add(
        "workshop",
        l.workshop
          ? "Suspendre l’atelier"
          : "Atelier · 8 bois et 4 pierres locaux pour 5 or",
        {},
        () => {
          l.workshop = !l.workshop;
        },
      );
  }
  if ((own || friend) && id && !l.route)
    add(
      "route",
      "Ouvrir une route",
      { wood: 14, gold: 8 },
      () => {
        l.route = true;
      },
      s.level < 4 ? "Village niveau 4" : "",
    );
  if (r.comptoir?.land === id) {
    const contract = r.comptoir;
    const close = add("ferme-comptoir","Comptoir fermé",{},() => closeComptoir(r,"cancelled"));
    const confirm = close.execute;
    close.execute = () => contract === r.comptoir ? confirm() : "Le comptoir a changé.";
  } else if (!own && !friend && l.id) {
    const quotedOwner = l.owner;
    const lease = add(
      "comptoir", "Comptoir signé", { wood: 14, gold: 8 },
      () => {
        const window = comptoirWindow(r,l,r.time);
        r.comptoir = { land: id, owner: quotedOwner, opened: r.time, until: window.last + 1 };
        r.comptoirUsed = true;
      },
      r.comptoir ? "Un comptoir est déjà ouvert" :
        r.comptoirUsed ? "Concession déjà utilisée" : s.level > 4 ?
          "Concession proposée au niveau 4 uniquement" : comptoirTerms(s,r,l),
    );
    if (!lease.reason) {
      const window = comptoirWindow(r,l,r.time);
      const seconds = (tick: number) => Math.ceil((tick - r.time) / 10);
      lease.detail = "Caisse : " + cargo[l.kind] + " · 4 caisses au plus.\n" +
        "Port fermé, perdu ou influence sous 60 % : arrêt sans remboursement.\n" +
        "1re caisse : " + seconds(window.first) +
        " s · Fin : " + seconds(window.last) + " s (temps de jeu).\n" +
        "Ni alliance, ni crédit pour Commerce." +
        (/(bois|pierres|vivres)/.test(cargo[l.kind]) ? "\nLe surplus n’est pas stocké." : "");
    }
    const pay = lease.execute;
    lease.execute = () => lease.reason ||
      (r.comptoir ? "Un comptoir est déjà ouvert" :
        r.comptoirUsed ? "Concession déjà utilisée" : s.level > 4 ?
          "Concession proposée au niveau 4 uniquement" : comptoirTerms(s,r,l,quotedOwner) ||
        (s.wood < 14 || r.gold < 8 ? "Réserves insuffisantes" : pay()));
  }
  if (!own) {
    {
      const welcome = offersWelcomeCargo(s, r, l);
      const arrival = Math.ceil((r.time + crossingTicks(r, id, 0)) / 10) * 10;
      add(
        welcome ? "aid-welcome" : "aid",
        welcome ? "Offrande · caisse de bienvenue" : "Offrande · +25 influence",
        { food: 14, gold: 5 },
        () => {
          l.faith = Math.min(100, l.faith + offeringInfluence);
          if (!welcome) return;
          sail(r, id, 0, "trade");
          const ship = r.ships.at(-1)!;
          ship.welcomeCargo = true;
          ship.arrival = ship.end = arrival;
          r.welcomeCrate = "underway";
          news(r, "Caisse de bienvenue de " + l.name + " · en mer");
        },
        l.faith === 100 ? "Déjà fidèle" : "",
      );
      if (welcome) {
        const seconds = Math.ceil((arrival - r.time) / 10);
        items.at(-1)!.detail =
          "+25 influence · " +
          WELCOME_LOAD_LABEL +
          " dans " +
          seconds +
          " s (une seule caisse)";
      }
      if (!friend)
        add(
          "pact",
          "Alliance avec " + gods[l.owner],
          { gold: 15 },
          () => {
            r.pacts.push(l.owner);
            r.pressure = Math.max(0, (r.pressure ?? 0) - 1);
            r.ships = r.ships.filter((f) => !pactCancelsFleet(r, f, l.owner));
          },
          s.level < 5
            ? "Village niveau 5"
            : l.faith < 50
              ? "50 % d’influence"
              : "",
        );
    }
    const attachment = add(
      "unite",
      "Rattachement pacifique",
      { gold: 18 },
      () => {
        l.owner = 0;
        l.loyalty = 95;
        l.faith = 100;
      },
      l.owner === l.charterGod
        ? "Indépendance garantie par la charte"
        : s.level < 5
          ? "Village niveau 5"
          : busy
            ? "Expédition en cours"
            : l.faith < 100
              ? "100 % d’influence"
              : "",
    );
    // Only disclose a last sovereign port on a fully revealed chart.
    const pact = items.find((o) => o.id === "pact");
    if (
      pact &&
      !pact.reason &&
      !attachment.reason &&
      !r.victories.includes("Diplomatie") &&
      r.lands.every((land) => land.known)
    ) {
      const living = new Set(
        r.lands.filter((land) => land.owner > 0).map((land) => land.owner),
      );
      if (
        living.size === 2 &&
        diplomaticVictory(r, l.owner) &&
        r.lands.filter((land) => land.owner === l.owner).length === 1
      ) {
        pact.detail = "Victoire Diplomatie";
        attachment.detail =
          "Dernier port de " +
          gods[l.owner] +
          " : une seule divinité étrangère restera.";
      }
    }
    if (!friend) {
      const attack = add(
        "attack",
        "Offensive · force " + might(s),
        { wood: 20, food: 26, gold: 8 },
        () => {
          r.war = true;
          r.next = Math.min(r.next, r.time + 300);
          sail(r, 0, id, "attack", might(s));
          l.faith = Math.max(0, l.faith - assaultTargetPenalty);
          for (const other of r.lands)
            if (other.owner > 0 && other !== l)
              other.faith = Math.max(0, other.faith - assaultElsewherePenalty);
        },
        s.level < 5
          ? "Village niveau 5"
          : busy || r.ships.some((f) => f.mission === "attack")
            ? "Offensive en cours"
            : r.peace > r.time
              ? "Trêve active"
              : s.people.length < 12
                ? "12 habitants requis"
                : "",
      );
      if (!attack.reason)
        attack.supportPreview = () => closestOffensiveSupport(r, id);
    } else
      add("break", "Rompre le pacte", {}, () => {
        r.pacts = r.pacts.filter((g) => g !== l.owner);
        for (const other of r.lands)
          if (other.owner === l.owner) {
            other.route = false;
            other.faith = 0;
          }
      });
    miracle(
      "convert",
      "Conversion · +45 influence",
      6,
      35,
      () => (l.faith = Math.min(100, l.faith + 45)),
      l.faith === 100 ? "Déjà fidèle" : "",
    );
  }
  if (own && s.level >= 5)
    miracle(
      "shield",
      "Bouclier · " + shieldDuration / 10 + " s",
      5,
      45,
      () => {
        l.shield = r.time + shieldDuration;
        r.shieldReady = r.time + 1200;
      },
      (r.shieldReady ?? 0) > r.time
        ? "Recharge " + Math.ceil((r.shieldReady! - r.time) / 10) + " s"
        : "",
    );
  if (target?.god === 0 && r.time < target.arrival) {
    add("recall", "Rappeler la flotte", {}, () => {
      r.ships = r.ships.filter((f) => f !== target);
      s.wood += 10;
      s.food += 13;
    });
  }
  if (target && !resistance(l, r, target).protectedUntilEnd) {
    if (target.god !== 0)
      miracle(
        "twister",
        "Tornade · chasser la flotte",
        7,
        55,
        () => (r.ships = r.ships.filter((f) => f !== target)),
      );
    miracle(
      "avatar",
      "Avatar · +30 à votre camp",
      8,
      60,
      () => (target.boost += target.god === 0 ? 30 : -30),
    );
  }
  if (!own && !friend && l.fort)
    miracle("eruption", "Éruption · −2 fortifications", 9, 70, () => {
      l.fort = Math.max(0, l.fort - 2);
      l.faith = 0;
    });
  if (!id) {
    miracle(
      "tide",
      "Marées · accélère tes prochains départs",
      6,
      35,
      () => (r.tide = r.time + 900),
    );
    miracle("peace", "Trêve générale · 90 s", 7, 55, () => {
      r.peace = r.time + 900;
      r.ships = r.ships.filter((f) => !hostile(f));
    });
    if (r.lands.length === 9)
      miracle("creation", "Faire émerger Astrée", 9, 90, () => {
        r.lands.push({
          ...r.lands[1],
          town: undefined,
          workshop: false,
          id: 9,
          ...skyIslandSite(r.lands),
          kind: 9,
          name: "Astrée",
          owner: -1,
          pop: 0,
          loyalty: 100,
          known: true,
          route: false,
          faith: 0,
          fort: 0,
          crisis: 0,
          shield: 0,
        });
      });
  }
  return items;
}
export function order(s: State, id: number, key: string, founders?: FoundingCrew) {
  if (s.level < 3 || !s.realm?.lands[id]) return "Île indisponible";
  if (founders && key !== "settle") return "Action indisponible";
  const item = orders(s, id, founders).find((o) => o.id === key);
  return item ? item.execute() : "Action indisponible";
}

export function validRealm(r: Realm) {
  try {
    const finite = (...values: number[]) => values.every(Number.isFinite);
    const god = (n: number) => Number.isInteger(n) && n >= 0 && n < gods.length;
    return (
      [9, 10].includes(r.lands.length) &&
      r.lands[0].owner === 0 &&
      finite(
        r.time,
        r.next,
        r.rng,
        r.gold,
        r.earned,
        r.rituals,
        r.peace,
        r.tide,
        r.cooldown,
        r.pressure ?? 0,
        r.relaxAt ?? 0,
        r.shieldReady ?? 0,
        r.rank,
      ) &&
      r.lands.every(
        (l, i) =>
          l.id === i &&
          Number.isInteger(l.kind) &&
          typeof names[l.kind] === "string" &&
          l.name === names[l.kind] &&
          (l.owner === -1 || god(l.owner)) &&
          finite(
            l.x,
            l.z,
            l.pop,
            l.fort,
            l.faith,
            l.loyalty,
            l.shield,
            l.crisis,
          ) &&
          Number.isInteger(l.pop) &&
          l.pop >= 0 &&
          l.pop <= 60 &&
          l.fort <= 4,
      ) &&
      r.ships.every(
        (f) =>
          !!r.lands[f.from] &&
          !!r.lands[f.to] &&
          god(f.god) &&
          finite(f.start, f.arrival, f.end, f.strength, f.boost) &&
          (!f.intervention || ["grace", "surge"].includes(f.intervention)) &&
          f.arrival > f.start,
      ) &&
      r.pacts.every(god) &&
      Array.isArray(r.history) &&
      r.history.every((m) => typeof m === "string") &&
      r.energy.length === gods.length &&
      r.energy.every(Number.isFinite) &&
      r.victories.every(isVictoryPath)
    );
  } catch {
    return false;
  }
}
