import { test } from "node:test";
import assert from "node:assert/strict";
import { Raycaster, Scene, Vector3 } from "three";
import { create } from "../src/sim.ts";
import { models } from "../src/models.ts";
import { height } from "../src/world.ts";

const shrine = {
  kind: "Sanctuaire",
  x: -5,
  z: 1.8,
  built: 1,
  stock: -1,
  tier: 1,
  fire: 0,
};
const town = { ...create(87), level: 3, people: [], sites: [shrine] };
const shape = (belfry, sites = town.sites, miniature = false) => {
  const scene = new Scene();
  models(scene)(
    { ...town, sites },
    0,
    false,
    0,
    false,
    miniature,
    false,
    belfry,
  );
  scene.updateMatrixWorld(true);
  return scene;
};

test("Le toit du campanile se détache de chaque côté, à la place du rayon central", () => {
  const roof = (scene, side) =>
    new Raycaster(
      new Vector3(
        shrine.x + side * 0.23,
        height(town.seed, shrine.x, shrine.z) + 3.33 * 1.47,
        shrine.z + 1,
      ),
      new Vector3(0, 0, -1),
    )
      .intersectObjects(scene.children)
      .some((hit) => hit.point.z > shrine.z);
  const solar = shape(false),
    belfry = shape(true);
  for (const side of [-1, 1]) {
    assert.equal(roof(solar, side), false);
    assert.equal(
      roof(belfry, side),
      true,
      "le campanile forme une arête de toit visible au lieu d’un rayon",
    );
  }
});

test("Le campanile n’ajoute ni bâtiment hors du sanctuaire ni triangles supplémentaires", () => {
  const count = (scene) =>
    scene.children.reduce(
      (sum, mesh) =>
        mesh.isInstancedMesh
          ? sum +
            (mesh.count *
              (mesh.geometry.index?.count ??
                mesh.geometry.attributes.position.count)) /
              3
          : sum,
      0,
    );
  assert.equal(count(shape(true, [])), count(shape(false, [])));
  for (const miniature of [false, true])
    assert.ok(
      count(shape(true, town.sites, miniature)) <=
        count(shape(false, town.sites, miniature)),
    );
});
