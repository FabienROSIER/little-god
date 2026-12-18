import { test } from "node:test";
import assert from "node:assert/strict";
import { Matrix4, Quaternion, Scene, Vector3 } from "three";
import { create } from "../src/sim.ts";
import { models } from "../src/models.ts";
import { height } from "../src/world.ts";

function paving(seed, level, miniature = false) {
  const root = new Scene();
  models(root)(
    { ...create(seed), level, people: [], sites: [] },
    0,
    false,
    0,
    false,
    miniature,
  );
  let coast = 6;
  while (coast < 11 && height(seed, 0, coast) > 0.12) coast += 0.08;
  const slabs = [];
  root.traverse((mesh) => {
    if (!mesh.isInstancedMesh || mesh.geometry.type !== "BoxGeometry") return;
    for (let i = 0; i < mesh.count; i++) {
      const p = new Vector3(),
        scale = new Vector3(),
        matrix = new Matrix4();
      mesh.getMatrixAt(i, matrix);
      matrix.decompose(p, new Quaternion(), scale);
      if (
        Math.abs(p.x) < 0.6 &&
        p.z >= 6.67 &&
        p.z < coast - 0.52 &&
        scale.x >= 0.65
      )
        slabs.push({ x: p.x, y: p.y, z: p.z, r: scale.z / 2 });
    }
  });
  return { coast, slabs: slabs.sort((a, b) => a.z - b.z) };
}

test("Le chemin du village se raccorde au premier madrier sans dalle flottante", () => {
  for (const seed of [19, 42, 70, 96, 131]) {
    const { coast, slabs } = paving(seed, 3);
    assert.ok(
      slabs.length >= 4 && slabs.length <= 6,
      `dalles réellement visibles avant le quai, graine ${seed}`,
    );
    assert.ok(slabs[0].z - slabs[0].r < 6.72);
    assert.ok(slabs.at(-1).z + slabs.at(-1).r > coast - 0.57);
    for (const [i, slab] of slabs.entries()) {
      assert.ok(Math.abs(slab.y - height(seed, slab.x, slab.z)) < 0.08);
      if (i)
        assert.ok(slabs[i - 1].z + slabs[i - 1].r >= slab.z - slab.r - 1e-4);
    }
  }
});

test("La miniature et le village avant le vrai port ne dessinent pas cet accès", () => {
  assert.equal(paving(70, 2).slabs.length, 0);
  assert.equal(paving(70, 3, true).slabs.length, 0);
});
