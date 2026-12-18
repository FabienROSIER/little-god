import { random } from "./world.ts";
import { tick, type Site, type State } from "./sim.ts";

const coldRules =
  "Attise le foyer avec 12 bois. Touche les arbres marqués pour en couper (+9 bois, −5 chaleur).\nTouche un incendie pour l’éteindre avec 14 chaleur ou paie 9 bois pour préparer un pare-feu. À zéro chaleur ou trois maisons brûlées, tu perds.";
export const winterRules = "Survis 90 s. " + coldRules;
export type WinterScenario = "classic" | "refuge";
export const REFUGE_WOOD = 12;
export const REFUGE_TARGET = 2;
const convoys = [
  [160, 280],
  [410, 530],
  [680, 810],
] as const;
export const refugeRules =
  "Survis 90 s et livre " +
  REFUGE_WOOD +
  " bois à " +
  REFUGE_TARGET +
  " des " +
  convoys.length +
  " convois du refuge. " +
  "Un convoi se présente à " +
  convoys
    .map(([time]) => time / 10)
    .join(", ")
    .replace(/, ([^,]+)$/, " puis $1") +
  " s. Tu peux en laisser partir un.\n\n" +
  coldRules;
export type Winter = {
  world: State;
  rng: number;
  seed: number;
  t: number;
  heat: number;
  wood: number;
  hearts: number;
  guard: boolean;
  tree?: Site;
  fire?: Site;
  cut: number;
  saved: number;
  refuge?: number[];
  phase: "play" | "lost" | "won";
};
export function winter(
  s: State,
  seed: number,
  scenario: WinterScenario = "classic",
): Winter {
  const world = structuredClone(s);
  world.dry = 0;
  world.event = Number.MAX_SAFE_INTEGER;
  for (const b of world.sites) b.fire = 0;
  const w: Winter = {
    world,
    seed,
    rng: seed,
    t: 0,
    heat: 85,
    wood: 24 + Math.min(12, s.wood),
    hearts: 3,
    guard: false,
    cut: 0,
    saved: 0,
    phase: "play",
  };
  if (scenario === "refuge") w.refuge = [];
  selectTree(w);
  return w;
}
function selectTree(w: Winter) {
  const trees = w.world.sites.filter(
    (b) =>
      (b.kind === "Arbre" || b.kind === "Verger") &&
      b.stock >= 0 &&
      Math.abs(b.x) < 8.6 &&
      b.z > -4.5 &&
      b.z < 5.4,
  );
  w.tree = trees[Math.floor(random(w) * trees.length)];
}
export function nextRefugeArrival(w: Winter) {
  return convoys.find(([arrival]) => arrival > w.t)?.[0];
}
export function refugeConvoy(w: Winter) {
  if (!w.refuge || w.refuge.length >= REFUGE_TARGET) return;
  for (const [id, [arrival, departure]] of convoys.entries()) {
    if (w.t >= arrival && w.t < departure && !w.refuge.includes(id))
      return { id, departure };
  }
}
export function refugeReplayHint(w: Winter) {
  const served = w.refuge;
  if (
    w.phase !== "lost" ||
    !served ||
    w.t !== 900 ||
    !w.heat ||
    !w.hearts ||
    served.length >= REFUGE_TARGET
  )
    return "";
  const missed = convoys.find((_, id) => !served.includes(id));
  return missed
    ? "Au prochain essai, réserve " +
        REFUGE_WOOD +
        " bois pour le convoi de " +
        missed[0] / 10 +
        " à " +
        missed[1] / 10 +
        " s."
    : "";
}
export function winterAction(
  w: Winter,
  action: "feed" | "guard" | "chop" | "snow" | "deliver",
) {
  if (w.phase !== "play") return false;
  switch (action) {
    case "deliver": {
      const convoy = refugeConvoy(w);
      if (!convoy || !w.refuge || w.wood < REFUGE_WOOD) return false;
      w.wood -= REFUGE_WOOD;
      w.refuge.push(convoy.id);
      break;
    }
    case "feed":
      if (w.wood < 12 || w.heat >= 100) return false;
      w.heat = Math.min(100, w.heat + 34);
      w.wood -= 12;
      break;
    case "guard":
      if (w.guard || w.wood < 9) return false;
      w.guard = true;
      w.wood -= 9;
      break;
    case "chop":
      if (!w.tree || w.heat <= 5) return false;
      w.wood += 9;
      w.heat -= 5;
      w.tree.stock = -999;
      w.tree = undefined;
      w.cut++;
      break;
    case "snow":
      if (!w.fire || w.heat <= 14) return false;
      w.heat -= 14;
      w.fire.fire = 0;
      w.fire = undefined;
      w.saved++;
      break;
  }
  return true;
}
export function winterTick(w: Winter, onStrike: (site: Site) => void) {
  if (w.phase !== "play") return;
  w.t++;
  const s = w.world;
  w.heat = Math.max(0, w.heat - (w.t <= 300 ? 0.14 : w.t <= 600 ? 0.2 : 0.26));
  tick(s);
  if (w.fire && !w.fire.fire) {
    w.fire = undefined;
    w.hearts--;
    w.wood = Math.max(0, w.wood - 6);
  }
  if (w.heat <= 0 || !w.hearts) {
    w.phase = "lost";
    return;
  }
  if (!w.tree || w.tree.stock < 0) w.tree = undefined;
  if (w.t % 50 === 0) selectTree(w);
  if ([90, 235, 370, 500, 630, 740, 835].includes(w.t)) {
    const homes = s.sites.filter((b) => b.kind === "Maison");
    const q = homes[Math.floor(random(w) * homes.length)];
    if (w.guard) {
      w.guard = false;
      w.saved++;
    } else {
      w.fire = q;
      q.fire = w.t > 600 ? 58 : w.t > 300 ? 74 : 94;
      onStrike(q);
    }
  }
  if (w.t === 900)
    w.phase = !w.refuge || w.refuge.length >= REFUGE_TARGET ? "won" : "lost";
}
export const winterScore = (w: Winter) =>
  Math.floor(
    w.t +
      w.heat * 4 +
      w.saved * 175 +
      w.hearts * 150 +
      Math.max(0, 12 - w.cut) * 30,
  );

// Une survie sans ravitaillement reste chiffrée, sans établir de record.
export function winterRecord(w: Winter, previous: number) {
  if (w.phase === "play" || (w.refuge && w.phase !== "won")) return previous;
  return Math.max(previous, winterScore(w));
}
