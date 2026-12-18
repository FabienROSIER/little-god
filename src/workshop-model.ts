import type { batch } from "./models.ts";
import type { Land } from "./realm.ts";
import { height } from "./world.ts";

type Put = ReturnType<typeof batch>["put"];

// A display of an existing trading order, not a clickable building or a mine.
export function drawWorkshop(
  put: Put,
  seed: number,
  land: Land,
  detail: boolean,
) {
  if (
    !land.id ||
    land.owner !== 0 ||
    !land.route ||
    !land.workshop ||
    !land.town
  )
    return;

  // Clear of the housing lots, the main food deliveries and the landing beach.
  const x = -3.05,
    z = 3.48,
    y = height(seed, x, z);
  const adobe = land.kind === 6 ? 0xc18a5c : 0xb9a687;
  const brick = land.kind === 6 ? 0x915840 : 0x746052;
  const cover = land.kind === 6 ? 0x3f7777 : 0x507769;
  const wood = 0x634b36;
  const ready = land.town.wood >= 8 && land.town.stone >= 4;

  put("box", adobe, x, y + 0.06, z, 1.34, 0.19, 1.03);
  put("box", brick, x - 0.32, y + 0.46, z - 0.03, 0.64, 0.78, 0.68);
  put("box", brick, x - 0.41, y + 1.08, z - 0.13, 0.35, 1.12, 0.37);
  put("box", adobe, x - 0.41, y + 1.68, z - 0.13, 0.43, 0.16, 0.42);
  put(
    "box",
    ready ? 0xf3b263 : 0x483a35,
    x - 0.33,
    y + 0.35,
    z + 0.321,
    0.34,
    0.31,
    0.038,
  );
  put("box", cover, x + 0.18, y + 0.74, z + 0.03, 1.01, 0.11, 0.83, 0, 0, 0.14);
  put("pole", wood, x + 0.54, y + 0.385, z + 0.28, 0.11, 0.74, 0.11);
  if (detail) put("box", adobe, x + 0.23, y + 0.36, z + 0.16, 0.57, 0.12, 0.54);
}
