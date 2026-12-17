import type { Point } from "./world.ts";
import { voyageDashes } from "./voyage-guide.ts";

const COAST = 4.12;
const ISLAND = 4.2;
const DIRECTIONS = 12;
const eps = 1e-8;
const gap = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.z - a.z);
const mix = (a: Point, b: Point, u: number): Point => ({
  x: a.x + (b.x - a.x) * u,
  z: a.z + (b.z - a.z) * u,
});
type Disc = Point & { radius: number };
type Route = {
  points: readonly Point[];
  legs: readonly number[];
  length: number;
};

function plan(points: readonly Point[]): Route {
  const legs = [0];
  for (let i = 1; i < points.length; i++)
    legs.push(legs[i - 1] + gap(points[i - 1], points[i]));
  return { points, legs, length: legs[legs.length - 1] };
}

function clearance(a: Point, b: Point, c: Point) {
  const x = b.x - a.x,
    z = b.z - a.z;
  const u = Math.max(
    0,
    Math.min(1, ((c.x - a.x) * x + (c.z - a.z) * z) / (x * x + z * z || 1)),
  );
  return Math.hypot(c.x - a.x - x * u, c.z - a.z - z * u);
}

function port(
  around: Point,
  facing: Point,
  radius: number,
  clear: (a: Point, b: Point) => boolean,
) {
  const direction = Math.atan2(facing.z - around.z, facing.x - around.x);
  const peg = (angle: number): Point => ({
    x: around.x + radius * Math.cos(direction + angle),
    z: around.z + radius * Math.sin(direction + angle),
  });
  const primary = peg(0);
  if (clear(primary, primary)) return primary;
  for (let n = 1; n <= 6; n++)
    for (const side of [1, -1]) {
      const p = peg((side * n * Math.PI) / 6);
      if (clear(p, p)) return p;
    }
  return primary;
}

function round(points: Point[], clear: (a: Point, b: Point) => boolean) {
  const curved = [points[0]];
  for (let i = 1; i < points.length - 1; i++) {
    const [a, b, c] = points.slice(i - 1, i + 2);
    const shift = Math.min(0.56, gap(a, b) * 0.22, gap(b, c) * 0.22);
    const lo = mix(b, a, shift / gap(a, b)),
      hi = mix(b, c, shift / gap(b, c));
    const pieces = Array.from({ length: 5 }, (_, k) => {
      const u = k / 4;
      return mix(mix(lo, b, u), mix(b, hi, u), u);
    });
    if (
      pieces.every((p, i) =>
        clear(i ? pieces[i - 1] : curved[curved.length - 1], p),
      )
    )
      curved.push(...pieces);
    else curved.push(b);
  }
  return [...curved, points[points.length - 1]];
}

/** Render-only shore-to-shore path. Keep the route symmetric and direct
 * unless another shoreline would obstruct it. Never recalculate trip time. */
export function seaRoute(
  ports: readonly Point[],
  from: number,
  to: number,
): Route {
  if (from > to) return plan([...seaRoute(ports, to, from).points].reverse());
  const a = ports[from],
    b = ports[to];
  if (a === b || gap(a, b) < eps) return plan([a, b]);
  const coast = Math.min(COAST, gap(a, b) * 0.49);
  const islands: Disc[] = ports.map((p, i) => ({
    ...p,
    radius: i === from || i === to ? Math.min(3.96, coast - 0.01) : ISLAND,
  }));
  const clear = (u: Point, v: Point) =>
    islands.every((i) => clearance(u, v, i) + eps >= i.radius);
  const start = port(a, b, coast, clear),
    end = port(b, a, coast, clear);
  if (clear(start, end)) return plan([start, end]);

  // Prefer a bend beside the island, not behind its label below the coast.
  // This is a soft tie-breaker: an open channel always wins.
  const captions = islands
    .filter(
      (i, n) => n !== from && n !== to && clearance(start, end, i) < i.radius,
    )
    .map((i) => ({ x: i.x, z: i.z + 3.55 }));
  const bannerPenalty = (u: Point, v: Point) =>
    captions.reduce(
      (total, label) => total + 2.8 * Math.max(0, 2.7 - clearance(u, v, label)),
      0,
    );

  // A small visibility graph only for obstructed paths. Circumscribed
  // polygons keep their chords outside the shoreline clearance.
  const nodes = [start, end];
  for (const island of islands) {
    const radius = island.radius / Math.cos(Math.PI / DIRECTIONS) + 0.14;
    for (let i = 0; i < DIRECTIONS; i++) {
      const angle = (Math.PI * 2 * i) / DIRECTIONS;
      const p = {
        x: island.x + Math.cos(angle) * radius,
        z: island.z + Math.sin(angle) * radius,
      };
      if (clear(p, p)) nodes.push(p);
    }
  }
  const done = new Set<number>(),
    cost = nodes.map((_, i) => (i === 0 ? 0 : Infinity)),
    back = nodes.map(() => -1);
  while (done.size < nodes.length) {
    let u = -1,
      best = Infinity;
    for (let i = 0; i < nodes.length; i++)
      if (!done.has(i) && cost[i] < best) {
        best = cost[i];
        u = i;
      }
    if (u < 0 || u === 1) break;
    done.add(u);
    for (let v = 0; v < nodes.length; v++) {
      if (done.has(v)) continue;
      const next =
        best + gap(nodes[u], nodes[v]) + bannerPenalty(nodes[u], nodes[v]);
      if (next + eps < cost[v] && clear(nodes[u], nodes[v])) {
        cost[v] = next;
        back[v] = u;
      }
    }
  }
  if (back[1] < 0) return plan([start, end]);
  const chosen: Point[] = [];
  for (let i = 1; i >= 0; i = back[i]) chosen.push(nodes[i]);
  return plan(round(chosen.reverse(), clear));
}

export function seaPosition(route: Route, distance: number) {
  const d = Math.max(0, Math.min(distance, route.length));
  let i = 1;
  while (i + 1 < route.legs.length && route.legs[i] < d) i++;
  const from = route.legs[i - 1],
    to = route.legs[i],
    a = route.points[i - 1],
    b = route.points[i];
  return {
    ...mix(a, b, (d - from) / (to - from || 1)),
    from,
    to,
    angle: Math.atan2(b.x - a.x, b.z - a.z),
  };
}

/** Sample the same path as the ship. Clip strokes before a bend. */
export function seaDashes(route: Route, progress: number) {
  return voyageDashes(0, route.length, progress).map((dash) => {
    const leg = seaPosition(route, dash.offset);
    const lo = Math.max(leg.from, dash.offset - dash.length / 2),
      hi = Math.min(leg.to, dash.offset + dash.length / 2);
    const offset = (lo + hi) / 2;
    return {
      ...seaPosition(route, offset),
      offset,
      length: hi - lo,
      passed: dash.passed,
    };
  });
}
