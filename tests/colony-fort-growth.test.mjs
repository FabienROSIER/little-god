import test from "node:test";
import a from "node:assert/strict";
import {cast,create,request,tick,chooseVillagePlan} from "../src/sim.ts";
import {advance,realm,orders,defense} from "../src/realm.ts";
function action(s,id,key) {
  return orders(s,id).find(o=>o.id===key&&!o.reason);
}
function tickCare(s) {
  const q=request(s);
  if(q&&(q.i===0||q.i===2))cast(s,q.i,q.target??{x:0,z:0});
  tick(s);advance(s);
}
function twoDestinations() {
  const s=create(1);
  for(let i=0;i<10000;i++){
    if(i===50)cast(s,1,{x:2,z:0});
    if(i===180)chooseVillagePlan(s,"harbor");
    if(s.level>=4){
      const r=realm(s);
      if(!r.lands[2].known && !r.ships.some(f=>f.mission==="explore"))action(s,2,"explore")?.execute();
      if([1,2].every(id=>action(s,id,"settle")))return s;
    }
    tickCare(s);
  }
  throw Error("Deux fondations absentes");
}
test("le bouton Fortifier décrit une croissance future réellement obtenue à terrain et route comparables",()=>{
  const ready=twoDestinations();
  for(const id of [1,2]){
    const s=structuredClone(ready), r=s.realm;
    action(s,id,"settle").execute();
    while(r.lands[id].owner!==0)tickCare(s);
    action(s,id,"route").execute();
    const l=r.lands[id], base=structuredClone(s);
    a.equal(l.pop,5);
    const fort=action(s,id,"build");
    a.equal(fort.title,"Fortifier · +10 défense");
    a.equal(fort.cost,"16 pierres · 12 bois");
    a.match(fort.detail,/Plafond : 12 → 20 hab\. · maisons et vivres requis/);
    const guard=defense(l,r),food=l.town.food;
    fort.execute();
    a.equal(l.pop,5);
    a.equal(l.town.food,food);
    a.equal(defense(l,r),guard+10);
    a.equal(s.stone,base.stone-16);
    a.equal(s.wood,base.wood-12);
    a.match(action(s,id,"build").detail,/20 → 28 hab/);
    for(let i=0;i<1700;i++){tickCare(base);tickCare(s);}
    a.equal(base.realm.lands[id].pop,12);
    a.ok(l.pop>12 && l.pop<=20);
  }
});

test("l’information économique ne s’affiche ni sous la brume, ni pendant l’attaque, ni au dernier fort",()=>{
  const s=twoDestinations(), r=s.realm;
  action(s,1,"settle").execute();
  while(r.lands[1].owner!==0)tickCare(s);
  const own=r.lands[1];
  a.ok(!orders(s,r.lands.find(l=>!l.known).id).some(o=>o.id==="build"));
  r.ships.push({mission:"raid",from:5,to:1,god:4,start:r.time,arrival:r.time+100,end:r.time+200,strength:30,boost:0});
  a.equal(action(s,1,"build").detail,undefined);
  r.ships.pop();
  own.fort=4;
  a.equal(orders(s,1).find(o=>o.id==="build").reason,"Maximum");
  a.equal(orders(s,1).find(o=>o.id==="build").detail,undefined);
});
