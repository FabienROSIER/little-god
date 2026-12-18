import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { Matrix4, OrthographicCamera, Vector3 } from 'three';
import * as view from '../src/construction-camera.ts';
import { create, tick } from '../src/sim.ts';
import { height } from '../src/world.ts';

// Real projection, including the ahead-of-centre offset in the village's orbit.
function project(seed, site, span, angle, pose) {
  const width = span * (320 / 568);
  const camera = new OrthographicCamera(-width / 2, width / 2, span / 2, -span / 2, .01, 100);
  const forward = new Vector3(Math.sin(angle), 0, Math.cos(angle));
  const look = new Vector3(pose.x,0,pose.z).addScaledVector(forward, span * .064);
  camera.position.copy(look).addScaledVector(forward,46 * Math.cos(pose.tilt));
  camera.position.y = 46 * Math.sin(pose.tilt);
  camera.lookAt(look);
  camera.updateMatrixWorld();
  return new Vector3(site.x, height(seed,site.x,site.z)+.28,site.z)
    .applyMatrix4(new Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
}

function actualConstruction(seed) {
  const state=create(seed);
  while (state.t < 500) {
    tick(state);
    const site=state.sites.find(q=>q.kind==='Maison' && q.stock>=0 && q.built>.05 && q.built<1);
    if(site) return {state,site};
  }
  throw new Error("Chantier de test introuvable");
}

test('la vue d’un chantier centre vraiment ses fondations sans imposer un zoom ou azimut', () => {
  const {state,site}=actualConstruction(42);
  for(const [span,angle] of [[37.275,.05],[18,-.286],[11,1.24]]) {
    const pose=view.constructionCamera(state,site,angle,span,.85);
    const projected=project(state.seed,site,span,angle,pose);
    assert.ok(Math.hypot(projected.x,projected.y)<1e-8);
  }
  assert.equal(view.constructionCamera(state,site,.05,37.275,.85).tilt,1.12);
});

test('la vue d’un chantier ne change pas une inclinaison haute ou sans arbre devant', () => {
  const blocked=actualConstruction(42);
  const open=actualConstruction(3);
  assert.equal(view.constructionCamera(blocked.state,blocked.site,.05,37.275,1.4).tilt,1.4);
  assert.equal(view.constructionCamera(open.state,open.site,.05,37.275,.85).tilt,.85);
});
