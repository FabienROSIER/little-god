import test from "node:test";
import assert from "node:assert/strict";
import * as rules from "../src/realm.ts";
import { cast } from "../src/sim.ts";
import { decodeCampaignSnapshot, selectCampaignWriting } from "../src/save.ts";
import { takeOrder } from "../src/turning-point.ts";
import { foundingCrewCampaign } from "./fixtures/founding-crew-campaign.mjs";

const names = people => people.map(p=>p.name);
const party = () => {
  const x = foundingCrewCampaign(20);
  assert.equal(x.town.t,1310);
  assert.equal(x.aim.name,"Iris");
  assert.ok(cast(x.town,3,x.aim));
  assert.equal(x.town.energy,75);
  return x;
};
test("Givre : mêmes cinq places et même prix, zéro ou cinq bénis conservés jusqu’à l’arrivée",()=>{
  for (const [plan, expected] of [
    ["send",["Tao","Inès","Yuna","Sol","Iris"]],
    ["keep",["Noé","Mira","Nao","Lou","Milo"]],
  ]){
    const {town:s,destination:l}=party(), before=JSON.stringify(s);
    const option=rules.foundingCrews(s,l.id)[plan];
    assert.deepEqual(names(option.crew),expected);
    assert.equal(option.blessed,plan==="send"?5:0);
    assert.equal(JSON.stringify(s),before,"consulter les équipes ne touche pas à la partie");
    const dep=[s.wood,s.food,s.stone], old=s.people.slice();
    const listed=rules.orders(s,l.id,option).find(a=>a.id==="settle");
    assert.equal(listed.reason,"");
    takeOrder(s,l.id,"settle",option);
    const f=s.realm.ships.at(-1);
    assert.deepEqual(names(f.founders),expected);
    assert.deepEqual(s.people,old.filter(p=>!option.crew.includes(p)));
    assert.deepEqual([s.wood,s.food,s.stone],dep.map((n,i)=>n-[18,24,6][i]));
    assert.deepEqual(s.turningPoint.snapshot,JSON.parse(before));
    const backup=decodeCampaignSnapshot(JSON.stringify(s));
    assert.deepEqual(backup.realm.ships.at(-1).founders, f.founders);
    while(s.realm.time<Math.ceil(f.end/10)*10)rules.advance(s);
    assert.equal(l.owner,0);
    assert.deepEqual(names(l.town.people),expected);
    assert.equal(l.town.people.filter(p=>p.bless>0).length,option.blessed);
    assert.equal(rules.foundingCrews(s,l.id),undefined);
  }
});
test("Une équipe devenue caduque ne part pas par défaut, même depuis l’ordre préparé ou en essai",()=>{
  for(const entry of ["order","takeOrder","prepared"]){
    const {town:s,destination:l}=party();
    const option=rules.foundingCrews(s,l.id).send;
    const queued=rules.orders(s,l.id,option).find(a=>a.id==="settle");
    option.crew[0].bless=0;
    const before=JSON.stringify(s);
    if(entry==="prepared")queued.execute();
    else if(entry==="takeOrder")takeOrder(s,l.id,"settle",option);
    else rules.order(s,l.id,"settle",option);
    assert.equal(JSON.stringify(s),before,entry+": ni embarquement ni dépense ni souvenir");
  }
  const {town:s,destination:l}=party();
  selectCampaignWriting(false);
  try{
    takeOrder(s,l.id,"settle",rules.foundingCrews(s,l.id).keep);
    assert.equal(s.turningPoint,undefined);
    assert.equal(s.realm.ships.at(-1).founders.filter(p=>p.bless>0).length,0);
  }finally{selectCampaignWriting(true);}
});
test("Sans écart entre les équipages, le navire prend toujours les cinq derniers",()=>{
  const {town:s,destination:l}=foundingCrewCampaign(20), last=s.people.slice(-5);
  assert.equal(rules.foundingCrews(s,l.id),undefined);
  rules.order(s,l.id,"settle");
  assert.deepEqual(s.realm.ships.at(-1).founders,last);
});
test("Ocre propose les noms naturels, quatre ou cinq personnes bénies, sans lancer de pouvoir",()=>{
  const {town:s,destination:l}=foundingCrewCampaign(13);
  assert.equal(s.t,1230);
  const c=rules.foundingCrews(s,l.id);
  assert.deepEqual(c.keep.crew,s.people.slice(-5));
  assert.deepEqual(names(c.send.crew),["Sol","Mira","Nao","Lou","Iris"]);
  assert.deepEqual([c.keep.blessed,c.send.blessed],[4,5]);
});
