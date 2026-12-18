import test from "node:test";
import a from "node:assert/strict";
import * as sim from "../src/sim.ts";
import {advance,realm} from "../src/realm.ts";
function mature(level,tier) {
  const town=sim.create(1);
  town.level=level; town.stone=4; town.wood=9; town.food=100;
  const houses=Array.from({length:level+1},(_,i)=>({x:i,z:2,kind:"Maison",built:1,tier,stock:20,fire:0}));
  town.sites=houses.concat(["Champ","Sanctuaire"].map(kind=>({kind,built:1,fire:0,stock:20,tier:1,x:4,z:4})));
  return town;
}
const check=(town)=>sim.housingPopulationWait(town);
test("les vrais seuils de maison suivent la capacité après extensions",()=>{
  const port=mature(3,3), town=mature(4,4);
  a.deepEqual(check(port),{people:8,required:25});
  a.deepEqual(check(town),{people:8,required:37});
  port.sites[0].tier=2; // The simulation starts an extension instead of pausing.
  a.equal(check(port),undefined);
  port.sites[0].tier=3;
  sim.populate(port,17);
  a.equal(check(port),undefined);
});
test("pas d'attente chiffrée pendant un chantier, une urgence ni si un prérequis manque",()=>{
 const change=[
  s=>s.sites[0].built=.8,s=>s.sites[4].built=.8,s=>s.stone=3,s=>s.wood=8,
  s=>s.people=[],s=>s.dry=20,s=>s.sites[1].fire=70,s=>s.food=s.people.length*2,
  s=>s.sites=s.sites.filter(l=>l.kind!=="Champ"),s=>s.level=5,
 ];
 for(const mutate of change){const s=mature(3,3);mutate(s);a.equal(check(s),undefined);}
});
test("graine 1 : la vue ne confond pas extension, pause démographique et cinquième maison",()=>{
 const s=sim.create(1); let seen,waiting=0,building=0,free=0;
 for(let i=0;i<5600;i++){
   if(i===50)sim.cast(s,1,{x:2,z:0}); if(i===180)sim.chooseVillagePlan(s,"harbor");
   if(s.level>=3&&!s.realm)realm(s);
   if(i%10===0){
     const q=sim.request(s);
     if(q&&(q.i===0||q.i===2))sim.cast(s,q.i,q.target??{x:0,z:0});
   }
   const forecast=check(s);
   if(s.level===3 && s.sites.some(b=>b.kind==="Maison"&&b.built<1)){
     building++;a.equal(forecast,undefined);
   }
   if(s.level===3 && s.sites.filter(b=>b.kind==="Maison"&&b.built===1).some(b=>b.tier<3)){
     free++;a.equal(forecast,undefined);
   }
   if(forecast){
     waiting++;
     if(s.level===3){seen=forecast.required;a.ok(forecast.people<forecast.required);}
   }
   sim.tick(s);advance(s);
   if(s.level===4)break;
 }
 a.equal(seen,25);
 a.ok(waiting>500 && building>120 && free>20);
 a.equal(s.level,4);
});
