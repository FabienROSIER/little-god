import test from 'node:test';
import assert from 'node:assert/strict';
import {DirectionalLight,HemisphereLight} from 'three';
import {lightCycle,sunlight} from '../src/lighting.ts';

function exposure(day, options){
 const sun=new DirectionalLight(), fill=new HemisphereLight();
 lightCycle(sun,fill,day,options);
 return {sun:[sun.intensity,sun.color.r,sun.color.g,sun.color.b],
  fill:[fill.intensity,fill.color.r,fill.color.g,fill.color.b],
  ground:[fill.groundColor.r,fill.groundColor.g,fill.groundColor.b]};
}
test('Le village profond augmente modérément les valeurs basses sans éclaircir le soleil',()=>{
 const old=exposure(0), after=exposure(0,true);
 assert.deepEqual(after.sun,old.sun);
 assert(after.fill[0]>old.fill[0]+.28);
 assert(after.fill[0]<exposure(1).fill[0]);
 assert(after.ground[0]>old.ground[0]+.13);
 assert(after.ground[1]>old.ground[1]+.10);
 assert.equal(after.ground[2],old.ground[2]);
 assert(after.fill[1]<after.fill[3]);
});
test('En plein jour le réglage est neutre ; au crépuscule il se résorbe sans palier',()=>{
 assert.deepEqual(exposure(1,true),exposure(1));
 assert.deepEqual(exposure(.6,true),exposure(.6));
 const day=sunlight(1450), delta=exposure(day,true).fill[0]-exposure(day).fill[0];
 assert(delta>0&&delta<.02);
 const naturalNight=sunlight(1598);
 assert(exposure(naturalNight,true).fill[0]-exposure(naturalNight).fill[0]>.06);
});
test('Le réglage est désactivé par défaut pour les voyages et scènes à ambiance dédiée',()=>{
 for(const t of [813,1450,1598,1662,2232]){
   const d=sunlight(t), dusk=Math.sin(d*Math.PI);
   assert.deepEqual(exposure(d,false),{
     sun:[.48+d*1.78,.47+.53*d+.1*dusk*(1-d),.52+.42*d-.09*dusk,.96-.39*dusk-.23*d],
     fill:[1.02+d*.46,.34+.57*d,.47+.46*d,1],
     ground:[.15+.43*d,.18+.43*d,.47+.14*d],
   });
 }
});
