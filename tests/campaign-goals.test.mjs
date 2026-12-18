import test from "node:test";
import assert from "node:assert/strict";
import { cast, create, tick } from "../src/sim.ts";
import { advance, orders, realm } from "../src/realm.ts";
import { nextHouseMaterials, seaGoal, villageGoal } from "../src/campaign-goals.ts";
import { earlyFoundationCampaign } from "./fixtures/early-foundation-campaign.mjs";

test("Le cap distingue l'objectif, les récoltes à trouver et une vraie rénovation",()=>{
 const town=create(42);
 assert.equal(nextHouseMaterials(town),"5 bois et 2 pierres");
 assert.deepEqual(villageGoal(town),{title:"Former un hameau",homes:2,needed:3,renovations:0});
 for(let i=0;i<8000;i++){
   if(i===50)cast(town,1,{x:2,z:0});
   tick(town);
   if(town.level===3 && town.sites.some(b=>b.kind==="Maison"&&b.tier>1&&b.built<1&&!b.ruinsUntil&&!b.fire)){
    const onlyFinished=town.sites.filter(b=>b.kind==="Maison"&&b.built===1).length;
    assert.equal(onlyFinished,3,"une vraie rénovation masque normalement la quatrième maison");
    assert.deepEqual(villageGoal(town),{title:"Ouvrir le commerce",homes:4,needed:5,renovations:1});
    return;
   }
 }
 assert.fail("La graine 42 doit rénover après ouverture du port");
});

test("Le cap suit un vrai départ sans fuite de nom ni achat implicite, puis liste les manques",()=>{
 const town=create(42);
 // Advance normally to the first port; no fake prior exploration.
 for(let i=0;i<10000&&town.level<3;i++){if(i===50)cast(town,1,{x:2,z:0});tick(town);}
 const r=realm(town); assert.equal(town.level,3);
 for(let i=0;i<2000&&(town.wood<4||town.food<4);i++){tick(town);advance(town);}
 const before=JSON.stringify(town), g=seaGoal(town);
 assert.match(g.title,/Reconnaître/); assert.equal(JSON.stringify(town),before);
 const unknown=r.lands[g.target]; assert.equal(unknown.known,false);
 assert.ok(!JSON.stringify(g).includes(unknown.name));
 const explore=orders(town,unknown.id).find(x=>x.id==="explore");
 assert.equal(explore.reason,"");
 explore.execute();
 assert.match(seaGoal(town).title,/en cours/);
 assert.ok(!JSON.stringify(seaGoal(town)).includes(unknown.name));
 for(let i=0;i<800&&!unknown.known;i++)advance(town);
 assert.equal(unknown.known,true);

 const ready=earlyFoundationCampaign(42,"field").town;
 ready.food=22;ready.wood=16;ready.stone=3;
 assert.match(seaGoal(ready).detail,/Manque : 2 bois, 2 vivres et 3 pierres/);
 ready.level=5;
 assert.match(seaGoal(ready).detail,/Un seul titre suffit/);
 ready.realm.victories.push("Commerce");
 assert.match(seaGoal(ready).title,/Commerce/);
});
