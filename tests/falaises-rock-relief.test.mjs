import { test } from "node:test";
import assert from "node:assert/strict";
import { Color, Matrix4, Quaternion, Scene, Vector3 } from "three";
import { create } from "../src/sim.ts";
import { models } from "../src/models.ts";

function renderDeposit(x, stock, mineralFlank) {
  const scene = new Scene();
  models(scene)(
    {
      ...create(6),
      people: [],
      sites: [{ kind: "Roche", x, z: 3, built: 1, stock, tier: 1, fire: 0 }],
    },
    0,
    false,
    0,
    false,
    true,
    mineralFlank,
  );
  const parts = [];
  scene.traverse((mesh) => {
    if (!mesh.isInstancedMesh) return;
    for (let i = 0; i < mesh.count; i++) {
      const matrix = new Matrix4(),
        color = new Color();
      const p = new Vector3(),
        scale = new Vector3();
      mesh.getMatrixAt(i, matrix);
      mesh.getColorAt(i, color);
      matrix.decompose(p, new Quaternion(), scale);
      parts.push({
        y: p.y,
        width: scale.x,
        color: color.getHex(),
        triangles:
          (mesh.geometry.index?.count ??
            mesh.geometry.attributes.position.count) / 3,
      });
    }
  });
  return parts.sort((a, b) => a.y - b.y);
}

test("Les gisements ouest se lisent en deux strates avec le même budget", () => {
  const ordinary = renderDeposit(-5, 10, false);
  const strata = renderDeposit(-5, 10, true);
  assert.deepEqual(
    strata.map((p) => p.triangles),
    ordinary.map((p) => p.triangles),
  );
  assert.ok(
    strata[1].y - strata[0].y > 0.18,
    "la couche supérieure se distingue du galet",
  );
  assert.ok(strata[1].width >= strata[0].width * 0.65);
});

test("Le profil de Falaises ne dessine ni ressource épuisée ni gisement hors du flanc", () => {
  assert.deepEqual(renderDeposit(-5, 0, true), []);
  assert.deepEqual(renderDeposit(5, 10, true), renderDeposit(5, 10, false));
});
