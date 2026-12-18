import test from 'node:test';
import assert from 'node:assert/strict';
import {Color,Matrix4,Scene,Vector3} from 'three';
import {models} from '../src/models.ts';
import {create} from '../src/sim.ts';
import {height} from '../src/world.ts';
import {naturalQuay} from './quai-ville-campaign.mjs';

const sailCloth=0x4c918d;
const g42=naturalQuay(42);
function draw(s,t=0,mini=false) {
  const scene=new Scene(), c=new Color(), m=new Matrix4(), p=new Vector3(), scale=new Vector3();
  models(scene)(s,t,false,0,false,mini);
  const items=[];
  for(const mesh of scene.children) if(mesh.isInstancedMesh)
    for(let i=0;i<mesh.count;i++){
      mesh.getColorAt(i,c);mesh.getMatrixAt(i,m);
      p.setFromMatrixPosition(m);scale.setFromMatrixScale(m);
      items.push({shape:mesh.geometry.type,c:c.getHex(),p:p.toArray(),scale:scale.toArray(),
        matrix:m.toArray(),tri:(mesh.geometry.index?.count??mesh.geometry.attributes.position.count)/3});
    }
  return items;
}
const isAbri=m=>m.c===sailCloth;
const coastAt=seed=>{let c=6;while(c<11&&height(seed,0,c)>.12)c+=.08;return c;};
test('Seule une route commerciale connue et active ajoute le large auvent du vrai quai',()=>{
 for(const s of [g42.exploration,g42.noRoute]) assert(!draw(s).some(isAbri));
 const parts=draw(g42.route), top=parts.find(isAbri);
 assert(top,"l’abri doit se voir sans attendre la première cargaison");
 assert(top.scale[0]>=1.4 && top.scale[2]>=1.2);
 const coast=coastAt(g42.seed);
 assert(top.p[0]<-.95&&top.p[2]<coast);
 assert(top.p[1]>height(g42.seed,top.p[0],top.p[2])+.8);
 assert(!draw(g42.route,0,true).some(isAbri),"pas de nouveau détail subpixel sur la carte");
});
test('La vraie liaison reste lisible entre les navires, mais jamais après perte ou rupture du pacte',()=>{
 const s=structuredClone(g42.route);
 assert(!s.realm.ships.some(f=>f.mission==='trade'));
 const original=draw(s).find(isAbri);
 assert(original);
 const from=s.realm.lands[1];
 s.realm.ships.push({from:1,to:0,god:0,mission:'trade',start:1,arrival:120,end:120,strength:0,boost:0});
 assert.deepEqual(draw(s,3).find(isAbri),original);
 s.realm.ships=[];
 from.owner=2;
 assert(!draw(s).some(isAbri),"port passé à l’ennemi");
 s.realm.pacts.push(2);
 assert(draw(s).some(isAbri),"une vraie route alliée est une liaison régulière");
 s.realm.pacts.length=0;
 from.owner=0;from.known=false;
 assert(!draw(s).some(isAbri),"pas de signal pour un itinéraire voilé ou non joignable");
 from.known=true;from.route=false;
 s.realm.welcomeCrate='underway';
 s.realm.comptoir={land:3,owner:s.realm.lands[3].owner,opened:s.realm.time,until:s.realm.time+750};
 assert(!draw(s).some(isAbri),"ni bienvenue ni concession temporaire");
});
test('Le ponton, ses treads et le canot gardent leurs matrices et la même animation',()=>{
 const c=coastAt(g42.seed);
 const serviceBoat=m=>m.p[2]>=c&&m.p[0]>.89&&m.p[0]<1.5;
 const key=m=>JSON.stringify([m.shape,m.c,m.matrix]);
 for(const t of [0,.5,1.3,2.1]) {
   const idle=draw(g42.noRoute,t), active=draw(g42.route,t);
   // Subtract the whole baseline multiset, not just meshes inside an arbitrary box.
   const byMatrix=new Map();
   for(const m of active) {
     const k=key(m);
     byMatrix.set(k,(byMatrix.get(k)??0)+1);
   }
   for(const m of idle){
     const k=key(m), count=byMatrix.get(k);
     assert(count,"un objet déjà présent a changé de position ou de couleur");
     if(count===1)byMatrix.delete(k);else byMatrix.set(k,count-1);
   }
   assert.equal([...byMatrix.values()].reduce((a,v)=>a+v,0),8);
   assert.deepEqual(active.filter(serviceBoat),idle.filter(serviceBoat));
   const extra=active.reduce((a,m)=>a+m.tri,0)-idle.reduce((a,m)=>a+m.tri,0);
   assert(extra>0&&extra<=120);
 }
 assert.notDeepEqual(draw(g42.route,0).filter(serviceBoat),draw(g42.route,1).filter(serviceBoat),"le canot de service flotte encore");
});

test('Le modèle suit la vraie route sauvegardée et sa fermeture, sans état décoratif enregistré', async()=>{
 const {decodeCampaignSnapshot}=await import('../src/save.ts');
 for(const [s,active] of [[g42.noRoute,false],[g42.route,true]]){
   const resumed=decodeCampaignSnapshot(JSON.stringify(s));
   assert(resumed?.realm);
   assert.equal(resumed.realm.lands[1].route,active);
   assert.equal(draw(resumed).some(isAbri),active);
 }
 const closed=structuredClone(g42.route);
 closed.realm.lands[1].route=false;
 const resumed=decodeCampaignSnapshot(JSON.stringify(closed));
 assert.equal(draw(resumed).some(isAbri),false);
});
