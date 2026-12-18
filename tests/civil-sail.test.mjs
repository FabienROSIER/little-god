import assert from "node:assert/strict";
import { test } from "node:test";
import { Box3, Matrix4, Scene, Vector3 } from "three";
import { batch } from "../src/models.ts";
import { civilSail } from "../src/civil-sail.ts";

function picture(yaw, scout) {
  const scene = new Scene();
  const ships = batch(scene, 20);
  civilSail(ships.put, 0, 0, 0, yaw, 0xffd469, 1, scout);
  ships.flush();
  const matrix = new Matrix4(),
    point = new Vector3(),
    bounds = new Box3();
  const batches = scene.children.map((mesh) => {
    const positions = mesh.geometry.attributes.position;
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      for (let j = 0; j < positions.count; j++)
        bounds.expandByPoint(
          point.fromBufferAttribute(positions, j).applyMatrix4(matrix),
        );
    }
    return { instances: mesh.count, triangles: mesh.geometry.index.count / 3 };
  });
  return { batches, height: bounds.max.y, bounds };
}

test("L’éclaireur se distingue du transport par un gréement plus haut, sans pièce ni passe 3D supplémentaire", () => {
  for (let i = 0; i < 16; i++) {
    const yaw = (i * Math.PI) / 8;
    const scout = picture(yaw, true),
      merchant = picture(yaw, false);
    assert.deepEqual(scout.batches, merchant.batches);
    assert.ok(
      scout.height > merchant.height + 0.42,
      "mât et toile haute de l’éclaireur",
    );
    assert.ok(scout.bounds.min.y >= 0.27, "la toile ne traverse pas la coque");
  }
});
