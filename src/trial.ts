import { random, type Point } from "./world.ts";

export const counters = [0, 6, 4];
export const threats = ["Brasier", "Brume", "Colosse"];
export const relics = [
  ["Sablier", "+2 s pour chaque faille"],
  ["Égide", "Récupère 2 cœurs, maximum 5"],
  ["Source", "+3 énergie par seconde"],
  ["Comète", "Météorite à 45 au lieu de 70"],
  ["Audace", "+50 % de points sur les contres"],
  ["Écho", "Chaque troisième contre rend 20 énergie"],
];
// Keep the foreground clear of the power tray, even on a narrow phone.
export const slots: Point[] = [
  { x: -5.5, z: -2 },
  { x: 0, z: -2 },
  { x: 5.5, z: -2 },
  { x: -5.5, z: 3 },
  { x: 0, z: 3 },
  { x: 5.5, z: 3 },
];
export type Rift = {
  id: number;
  slot: number;
  sequence: number[];
  life: number;
  max: number;
  boss: boolean;
};
export type Trial = {
  seed: number;
  rng: number;
  daily: boolean;
  hard: boolean;
  phase: "play" | "choose" | "lost" | "won";
  wave: number;
  hearts: number;
  energy: number;
  score: number;
  combo: number;
  best: number;
  hits: number;
  remaining: number;
  spawn: number;
  serial: number;
  rifts: Rift[];
  orb: number;
  orbTime: number;
  gifts: number[];
  offers: number[];
};
export function begin(seed: number, hard = false, daily = false): Trial {
  const t: Trial = {
    seed,
    rng: seed,
    daily,
    hard,
    phase: "play",
    wave: 1,
    hearts: hard ? 2 : 3,
    energy: 100,
    score: 0,
    combo: 0,
    best: 0,
    hits: 0,
    remaining: 5,
    spawn: 0,
    serial: 0,
    rifts: [],
    orb: -1,
    orbTime: 0,
    gifts: [],
    offers: [],
  };
  spawn(t);
  return t;
}
const roll = (t: Trial, n: number) => Math.floor(random(t) * n);
function spawn(t: Trial) {
  const boss = t.wave === 3 && t.remaining === 1;
  const free = slots
    .map((_, i) => i)
    .filter((i) => i !== t.orb && !t.rifts.some((r) => r.slot === i));
  if (boss) t.orb = -1;
  const slot = boss ? 4 : free[roll(t, free.length)];
  const sequence = [roll(t, 3)];
  const count = boss
    ? t.hard
      ? 7
      : 5
    : t.wave > 1 && t.remaining % 3 === 0
      ? 2
      : 1;
  while (sequence.length < count)
    sequence.push((sequence.at(-1)! + 1 + roll(t, 2)) % 3);
  const life =
    (boss ? 155 : 110 - t.wave * 12 + 20 * (count - 1)) +
    (t.gifts.includes(0) ? 20 : 0) -
    (t.hard ? 21 : 0);
  t.rifts.push({ id: t.serial++, slot, sequence, life, max: life, boss });
  t.remaining--;
  t.spawn = [0, 48, 32, 23][t.wave] - (t.hard ? 7 : 0);
}
export const meteorCost = (t: Trial) => (t.gifts.includes(3) ? 45 : 70);
function finishWave(t: Trial) {
  if (t.phase !== "play" || t.remaining || t.rifts.length) return;
  t.score += t.hearts * 100;
  t.orb = -1;
  t.phase = t.wave === 3 ? "won" : "choose";
  if (t.phase === "choose") {
    const pool = relics.map((_, i) => i).filter((i) => !t.gifts.includes(i));
    t.offers = [];
    while (t.offers.length < 3)
      t.offers.push(pool.splice(roll(t, pool.length), 1)[0]);
  }
}
export function choose(t: Trial, i: number) {
  if (t.phase !== "choose" || !t.offers.includes(i)) return;
  t.gifts.push(i);
  if (i === 1) t.hearts = Math.min(5, t.hearts + 2);
  t.energy = Math.min(100, t.energy + 35);
  t.wave++;
  t.remaining = t.wave === 2 ? 7 : 9;
  t.phase = "play";
  spawn(t);
}
// The trial has its own 10 Hz clock. Scoring never depends on render frames.
export function step(t: Trial, onBreach: (r: Rift) => void) {
  if (t.phase !== "play") return;
  t.energy = Math.min(100, t.energy + (t.gifts.includes(2) ? 0.85 : 0.55));
  if (t.orb >= 0 && --t.orbTime <= 0) t.orb = -1;
  for (const r of [...t.rifts]) {
    if (--r.life > 0) continue;
    onBreach(r);
    t.rifts.splice(t.rifts.indexOf(r), 1);
    t.combo = 0;
    t.hearts = r.boss ? 0 : t.hearts - 1;
    if (t.hearts <= 0) {
      t.phase = "lost";
      return;
    }
  }
  if (!t.rifts.length) t.spawn = Math.min(12, t.spawn);
  if (t.remaining && --t.spawn <= 0 && t.rifts.length < 3) {
    // Give the final guardian a clear stage.
    if (t.wave !== 3 || t.remaining !== 1 || !t.rifts.length) spawn(t);
  }
  finishWave(t);
}
export function strike(t: Trial, id: number, power: number) {
  if (t.phase !== "play") return "idle";
  if (id === -1 && t.orb >= 0) {
    t.orb = -1;
    t.energy = Math.min(100, t.energy + 25);
    t.score += 50;
    return "orb";
  }
  const r = t.rifts.find((r) => r.id === id);
  if (!r) return "idle";
  if (power === 5) {
    if (t.energy < meteorCost(t)) return "empty";
    t.energy -= meteorCost(t);
    // The guardian resists the area attack.
    t.score += 50 * t.rifts.filter((v) => !v.boss).length;
    t.rifts = t.rifts.filter((v) => v.boss);
    if (r.boss) r.sequence.shift();
    t.combo = 0;
  } else {
    if (!counters.includes(power)) return "idle";
    if (t.energy < 15) return "empty";
    if (counters[r.sequence[0]] !== power) {
      t.combo = 0;
      r.life = Math.max(1, r.life - 15);
      t.energy -= 5;
      return "wrong";
    }
    t.energy -= 15;
    t.hits++;
    t.combo++;
    t.best = Math.max(t.best, t.combo);
    t.score += Math.round(
      (80 +
        Math.round((40 * r.life) / r.max) +
        10 * Math.min(10, t.combo - 1)) *
        (t.gifts.includes(4) ? 1.5 : 1),
    );
    r.sequence.shift();
    if (t.gifts.includes(5) && t.hits % 3 === 0)
      t.energy = Math.min(100, t.energy + 20);
    if (t.hits % 4 === 0 && t.orb < 0 && !r.boss) {
      t.orb = (r.slot + 2) % slots.length;
      while (t.rifts.some((v) => v.slot === t.orb))
        t.orb = (t.orb + 1) % slots.length;
      t.orbTime = 48;
    }
  }
  if (r.boss && r.sequence.length)
    r.slot = 3 + ((r.slot - 3 + 1 + roll(t, 2)) % 3);
  if (!r.sequence.length) t.rifts = t.rifts.filter((v) => v !== r);
  finishWave(t);
  return "hit";
}
