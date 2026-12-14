// Isolate the maritime economy. Use the same initial stock for each run.
import { create, populate } from "../src/sim.ts";
import { realm, order, advance } from "../src/realm.ts";
for (const forts of [0, 2, 4]) {
  let held = 0;
  for (let seed = 1; seed <= 100; seed++) {
    const s = create(seed);
    populate(s, 60 - s.people.length);
    Object.assign(s, {
      level: 5,
      food: 360,
      wood: 200,
      stone: 200,
      glory: 3000,
    });
    const r = realm(s);
    order(s, 1, "settle");
    for (let j = 0; j < 6000; j++) {
      advance(s);
      if (j === 150) {
        order(s, 1, "route");
        for (let k = 0; k < forts; k++) order(s, 1, "build");
      }
      if (j === 300) order(s, 3, "attack");
    }
    if (r.lands[1].owner === 0) held++;
  }
  console.log(forts, "fortifications ·", held, "colonies conservées sur 100");
}
