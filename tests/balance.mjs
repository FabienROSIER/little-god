// Fixed seeds and action cadence make comparisons between revisions reproducible.
import { create, tick, cast } from "../src/sim.ts";
for (const mode of ["passif", "aide", "chaos"]) {
  const results = [];
  for (let j = 1; j <= 12; j++) {
    const s = create(j);
    for (let t = 0; t < 7200; t++) {
      if (t % 200 === 0 && mode === "aide")
        cast(
          s,
          s.dry || s.sites.some((b) => b.fire)
            ? 0
            : s.food < s.people.length * 3
              ? 2
              : 3,
          s.sites.find((b) => b.fire) ?? s.people[0] ?? s.sites[0],
        );
      if (t % 200 === 0 && mode === "chaos")
        cast(s, s.glory >= 85 ? 5 : 4, s.sites[0]);
      tick(s);
    }
    results.push([s.people.length, s.food, s.casts]);
  }
  const [population, vivres, pouvoirs] = results[0].map((_, i) =>
    Math.round(results.reduce((sum, r) => sum + r[i], 0) / results.length),
  );
  console.log(mode, { population, vivres, pouvoirs });
}
