import type { Kind, Person, State } from "./sim.ts";
import { height } from "./world.ts";

export const MAX_PARCELS = 3,
  PARCEL_LIFETIME = 1.15;
type Cargo = Extract<Kind, "Arbre" | "Roche" | "Verger" | "Champ">;
type Heading = { x: number; z: number; dx: number; dz: number; kind: Cargo };
type Parcel = Heading & { age: number; ground: number };
const isCargo = (kind?: Kind): kind is Cargo =>
  kind === "Arbre" || kind === "Roche" || kind === "Verger" || kind === "Champ";

/** Render-only receipts. Watch a known courier unload, not a balance rising. */
export function deliveryMotion() {
  let world: State | undefined,
    lastTick = -1;
  let loads = new Map<Person, Heading>(),
    next = new Map<Person, Heading>();
  const parcels: Parcel[] = [];
  function reset() {
    parcels.length = 0;
    loads.clear();
    next.clear();
    world = undefined;
    lastTick = -1;
  }
  function frame(s: State | undefined, dt: number): readonly Parcel[] {
    if (s !== world || (s && (s.t < lastTick || s.t - lastTick > 12))) {
      reset();
      world = s;
    }
    for (let i = parcels.length - 1; i >= 0; i--) {
      if ((parcels[i].age += dt) >= PARCEL_LIFETIME) parcels.splice(i, 1);
    }
    if (!s || s.t === lastTick) return parcels;
    lastTick = s.t;
    // Transfer only still-present people; a passenger leaving for another island
    // must not be interpreted as a delivery when they return.
    next.clear();
    for (const p of s.people) {
      const was = loads.get(p);
      if (isCargo(p.carry)) {
        const load = was ?? { x: p.x, z: p.z, dx: 1, dz: 0, kind: p.carry };
        const dx = p.x - load.x,
          dz = p.z - load.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.001) {
          load.dx = dx / d;
          load.dz = dz / d;
        }
        load.x = p.x;
        load.z = p.z;
        load.kind = p.carry;
        next.set(p, load);
      } else if (
        was &&
        !p.carry &&
        p.job === "Rapporte la récolte" &&
        p.wait > 0 &&
        parcels.length < MAX_PARCELS
      ) {
        parcels.push({
          ...was,
          x: p.x,
          z: p.z,
          age: 0,
          ground: height(s.seed, p.x, p.z),
        });
      }
    }
    const previous = loads;
    loads = next;
    next = previous;
    return parcels;
  }
  return { frame, reset };
}

export function parcelPose(parcel: Parcel, reduced: boolean) {
  const u = reduced ? 1 : Math.min(1, parcel.age / 0.52);
  // A low hand-to-ground arc; never points to a different person or building.
  return {
    along: 0.18 + u * 0.38,
    lift: 0.13 + (1 - u) * 0.27 + Math.sin(Math.PI * u) * 0.38,
    scale: reduced ? 1 : Math.min(1, (PARCEL_LIFETIME - parcel.age) / 0.28),
  };
}
