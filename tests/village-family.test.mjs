import test from 'node:test';
import assert from 'node:assert/strict';
import {only,readTown} from './village-family-model.mjs';

test('La petite maison étale ses deux pans en terre cuite distincts, à la bonne échelle',()=>{
 for(const mini of [false,true]) {
   const s=only('Maison');
   const m=readTown(s,0,false,false,mini);
   const slopes=m.rendered.filter(p=>p.type==="BufferGeometry");
   assert.equal(slopes.length,2);
   assert.notEqual(slopes[0].c,slopes[1].c,"la pente côté soleil ne doit pas se confondre avec l’autre");
   assert(slopes.every(p=>p.bounds.max.x-p.bounds.min.x>=1.8));
   assert(m.rendered.some(p=>p.type==="BoxGeometry"&&p.center[2]>.5&&p.span[0]>.4&&p.span[1]>.28&&p.c===0x2d6872),
     'une ouverture bleu patiné garde une vraie taille même en miniature');
   assert(m.triangles-readTown({...s,sites:[]},0,false,false,mini).triangles<=460);
 }
});
test('Le vrai moulin se reconnaît à son chapeau bleu minéral et ses quatre grandes voiles',()=>{
 for(const mini of [false,true]) {
  const s=only('Champ');
  const first=readTown(s,0,false,false,mini);
  const same=readTown(s,0.6,false,false,mini);
  const cap=first.rendered.find(p=>p.type==='ConeGeometry');
  assert.equal(cap?.c,0x366274);
  const sails=first.rendered.filter(p=>p.c===0xf6e5b3);
  assert.equal(sails.length,4);
  assert(sails.every(p=>p.span[0]>.53&&p.span[1]>.25));
  assert.notDeepEqual(sails.map(p=>p.center),same.rendered.filter(p=>p.c===0xf6e5b3).map(p=>p.center));
  assert(first.triangles-readTown({...s,sites:[]},0,false,false,mini).triangles<=304);
 }
});

test('Le moulin ordinaire s’ancre du côté intérieur de sa parcelle sans passer hors du carré cultivé',()=>{
 const s=only('Champ');
 for (const x of [-4.7,4.7]) {
   s.sites[0].x=x;
   const m=readTown(s,0);
   const turret=m.rendered.find(p=>p.type==="CylinderGeometry"&&p.c===0xffe4ad&&Math.abs(p.span[0]-.79)<.005);
   assert(turret);
   assert(Math.abs(turret.center[0])<Math.abs(x)-.5);
   assert(Math.hypot(turret.center[0]-x,turret.center[2])+.4<1.42);
 }
});
