import {
  colonyRecoveryStock,
  sanitizeLandingPriority,
  SUPPORT_CREW,
  validRealm,
} from "./realm.ts";
import { VILLAGE_RETURN, type State } from "./sim.ts";
const key = "little-god-v1";
export function load(): State | null {
  try {
    const s = JSON.parse(localStorage.getItem(key) ?? "null") as State | null;
    if (!s || !validState(s)) return null;
    if (s.realm && !validRealm(s.realm)) delete s.realm;
    if (s.realm) {
      sanitizeLandingPriority(s.realm);
      for (const l of s.realm.lands) {
        if (
          l.town &&
          (!validState(l.town) ||
            l.town.realm ||
            l.town.people.length !== l.pop)
        )
          delete l.town;
        if (l.town) {
          l.town.dry = 0;
          if (l.town.food >= colonyRecoveryStock(l.pop)) l.crisis = 0;
        }
      }
      s.realm.ships = s.realm.ships.filter((f) => {
        if (f.mission !== "support") return true;
        const team = f.detachment;
        return (
          team &&
          Number.isSafeInteger(team.home) &&
          team.home > 0 &&
          team.home < s.realm!.lands.length &&
          Number.isSafeInteger(team.assaultStart) &&
          (team.returning === undefined || team.returning === true) &&
          team.home === (team.returning ? f.to : f.from) &&
          Array.isArray(team.crew) &&
          team.crew.length === SUPPORT_CREW &&
          validState({ ...s, people: team.crew })
        );
      });
      for (const f of s.realm.ships)
        if (
          f.founders &&
          (!Array.isArray(f.founders) ||
            f.founders.length !== 5 ||
            !validState({ ...s, people: f.founders }))
        )
          delete f.founders;
    }
    if (!Number.isSafeInteger(s.legacy)) delete s.legacy;
    const returnAt = s.resettlementAt;
    if (
      returnAt !== undefined &&
      (!Number.isSafeInteger(returnAt) ||
        returnAt <= 0 ||
        returnAt > s.t + VILLAGE_RETURN.time ||
        s.people.length)
    )
      delete s.resettlementAt;
    return s;
  } catch {
    return null;
  }
}
export function save(s: State) {
  try {
    localStorage.setItem(key, JSON.stringify(s));
    return true;
  } catch {
    return false;
  }
}

function validState(s: State): boolean {
  try {
    if (
      s?.version !== 1 ||
      !Array.isArray(s.log) ||
      !Array.isArray(s.people) ||
      !Array.isArray(s.sites) ||
      !s.sites.length
    )
      return false;
    if (
      ![
        "seed",
        "rng",
        "t",
        "energy",
        "glory",
        "food",
        "wood",
        "stone",
        "level",
        "event",
        "birth",
        "serial",
        "casts",
        "tutorial",
        "dry",
      ].every((key) => Number.isFinite(s[key as keyof State]))
    )
      return false;
    if (
      !s.people.every(
        (p) =>
          typeof p.name === "string" &&
          [
            "x",
            "z",
            "faith",
            "hunger",
            "fatigue",
            "target",
            "wait",
            "bless",
            "fear",
          ].every((k) => Number.isFinite(p[k as keyof typeof p])),
      )
    )
      return false;
    if (
      !s.sites.every(
        (b) =>
          [
            "Maison",
            "Champ",
            "Sanctuaire",
            "Roche",
            "Verger",
            "Arbre",
          ].includes(b.kind) &&
          ["x", "z", "stock", "built", "tier", "fire"].every((k) =>
            Number.isFinite(b[k as keyof typeof b]),
          ),
      )
    )
      return false;

    return true;
  } catch {
    return false;
  }
}
