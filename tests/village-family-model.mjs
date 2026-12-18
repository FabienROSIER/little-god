import { Scene,Color,Matrix4,Vector3 } from 'three';
import {models} from '../src/models.ts';
import {create} from '../src/sim.ts';
import {height} from '../src/world.ts';
import {villageFamilyCampaign} from './village-family-campaign.mjs';

export const only=(kind,tier=1,built=1)=>({...create(42),level:1,people:[],
  sites:[{kind, x:0,z:0,stock:10,fire:0,built,tier}]});

export function readTown(s,t,night=false,snow=false,mini=false) {
  const scene=new Scene(), draw=models(scene);draw(s,t,night,0,snow,mini);
  const c=new Color(), m=new Matrix4(), span=new Vector3(), pos=new Vector3();
  const g=height(s.seed,0,0);
  const rendered=[];
  let batches=0,triangles=0,instances=0;
  for(const mesh of scene.children) if(mesh.count) {
    batches++;
    const n=(mesh.geometry.index?.count??mesh.geometry.attributes.position.count)/3;
    triangles+=n*mesh.count;instances+=mesh.count;
    mesh.geometry.computeBoundingBox();
    for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,m);mesh.getColorAt(i,c);span.setFromMatrixScale(m);pos.setFromMatrixPosition(m);
      rendered.push({c:c.getHex(), type:mesh.geometry.type,
        center:[pos.x,pos.y-g,pos.z],span:span.toArray(),
        bounds:mesh.geometry.boundingBox.clone().applyMatrix4(m),lod:mesh.material.type});
    }
  }
  return {instances,batches,triangles,rendered};
}
if(process.argv[1]?.endsWith('/village-family-model.mjs')){
 const size=({instances,batches,triangles})=>({instances,batches,triangles});
 for(const [role, state, night] of [
  ['maison',only('Maison'),false],['maison N3 nuit',only('Maison',3),true],
  ['moulin',only('Champ'),false],['sanctuaire',only('Sanctuaire'),false],
  ['G42 jour',villageFamilyCampaign(42),false],
  ['G13 nuit',villageFamilyCampaign(13,true),true],
 ])for(const mini of [false,true])console.log(JSON.stringify({role,mini,...size(readTown(state,0,night,false,mini))}));
}
