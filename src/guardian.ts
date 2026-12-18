import type { Scene } from "three";
import { batch } from "./models";
import { MIRROR_TARGET, slots, type Trial } from "./trial";
import { height } from "./world";

// Use a single pool for every apparition, including the final guardian.
export function apparitions(scene: Scene, seed: number) {
  const pool = batch(scene, 128),
    add = pool.put;
  return (run: Trial | undefined, t: number, snow: boolean) => {
    pool.reset();
    if (snow) {
      for (let i = 0; i < 115; i++) {
        const x = ((i * 17.27 + t * 0.9) % 24) - 12,
          z = ((i * 8.83) % 18) - 9;
        add(
          "light",
          0xc6f4ff,
          x,
          7 - ((i * 3.1 + t * 1.35) % 7),
          z,
          0.047 + (i % 3) * 0.022,
        );
      }
      const y = height(seed, 0, 1.6);
      for (let i = 0; i < 9; i++) {
        const u = i * 0.7;
        add(
          "stone",
          0x69556c,
          0.47 * Math.cos(u),
          y + 0.12,
          1.6 + 0.47 * Math.sin(u),
          0.28,
        );
        add(
          "light",
          i % 2 ? 0xff7926 : 0xffe566,
          0.17 * Math.cos(u),
          y + 0.4,
          1.6 + 0.17 * Math.sin(u),
          0.27,
          0.62 + 0.42 * Math.cos(t * 9 + i),
          0.27,
        );
      }
    }
    if (run)
      for (const r of run.rifts) {
        const { x, z } = slots[r.slot],
          y = height(seed, x, z);
        const color = [0xff6239, 0x68ffbe, 0xcb87ff][r.sequence[0]];
        for (let j = 0; j < 16; j++) {
          const a = t * 1.6 + (j * Math.PI) / 8;
          const d = (r.boss ? 2.45 : 1.55) + 0.13 * Math.cos(t * 4);
          add(
            "tile",
            color,
            x + d * Math.cos(a),
            y + 0.24 + 0.09 * Math.sin(j + t * 4),
            z + d * Math.sin(a),
            0.12,
            0.13,
            d * 0.32,
            -a,
          );
          if (j % 2 === 0)
            add(
              "light",
              color,
              x + d * Math.cos(a),
              y + 0.5 + ((j * 0.44 + t * 1.6) % 2),
              z + d * Math.sin(a),
              0.13,
              0.34,
              0.13,
            );
        }
        if (!r.boss) continue;
        const h = y + 4.4 + Math.sin(t * 3) * 0.18;
        add("stone", 0x351b55, x, h, z, 3.8, 3.4, 2.8, t * 0.3);
        add("stone", 0x15162b, x, h + 0.68, z + 0.77, 3.15, 2.7, 1.3, 0);
        add("stone", 0xfed474, x, h + 1.85, z + 0.25, 0.55, 1, 0.46, 0, 0.2);
        for (const f of [-1, 1]) {
          add(
            "fir",
            0xee9837,
            x + f * 1.53,
            h + 1.1,
            z,
            1.12,
            2.65,
            1.12,
            0,
            -f * 0.55,
          );
          add(
            "tile",
            color,
            x + f * 0.7,
            h + 1.48,
            z + 0.97,
            0.84,
            0.21,
            0.2,
            0,
            f * 0.36,
          );
          add(
            "stone",
            0x5c3574,
            x + f * 2.35,
            h - 0.54 + 0.35 * Math.cos(t * 4),
            z + 0.34,
            1.36,
            1.76,
            1.46,
            t,
          );
          for (let j = 0; j < 3; j++)
            add(
              "fir",
              0xffb85b,
              x + f * (2.07 + j * 0.34),
              h - 1.32 + 0.35 * Math.cos(t * 4),
              z + 0.7,
              0.35,
              0.82,
              0.35,
              0,
              Math.PI,
            );
        }
      }
    if (run?.mirrors) {
      // The visible lock stays at the village, not on camera or screen space.
      for (let i = 0; i < MIRROR_TARGET; i++) {
        const x = (i - 2.5) * 0.51,
          z = 5.3 + Math.abs(i - 2.5) * 0.13;
        const y = height(seed, x, z);
        const lit = i < run.mirrors.echoes;
        // Make the earned rune legible at the phone camera without adding flash or particles.
        const width = lit ? 0.35 : 0.17;
        add("stone", 0x54456a, x, y + 0.14, z, 0.34, 0.23, 0.34, 0.78);
        add(
          "light",
          lit ? 0xffd982 : 0x8e72b8,
          x,
          y + (lit ? 0.47 : 0.4),
          z,
          width,
          lit ? 0.72 : 0.2,
          width,
        );
      }
    }
    pool.flush();
  };
}
