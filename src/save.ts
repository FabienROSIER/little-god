import { validRealm } from "./realm.ts";
import type { State } from "./sim";
const key = "little-god-v1";
export function load(): State | null {
  try {
    const s = JSON.parse(localStorage.getItem(key) ?? "null");
    if (
      s?.version !== 1 ||
      !Array.isArray(s.log) ||
      !Array.isArray(s.people) ||
      !Array.isArray(s.sites) ||
      !s.sites.length
    )
      return null;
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
      ].every((key) => Number.isFinite(s[key]))
    )
      return null;
    if (
      !s.people.every(
        (p: Record<string, unknown>) =>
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
          ].every((k) => Number.isFinite(p[k])),
      )
    )
      return null;
    if (
      !s.sites.every(
        (b: Record<string, unknown>) =>
          typeof b.kind === "string" &&
          ["x", "z", "stock", "built", "tier", "fire"].every((k) =>
            Number.isFinite(b[k]),
          ),
      )
    )
      return null;
    if (s.realm && !validRealm(s.realm)) delete s.realm;
    if (!Number.isSafeInteger(s.legacy)) delete s.legacy;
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
