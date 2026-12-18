import { cast, create, chooseVillagePlan, request, tick } from "../src/sim.ts";
import { advance, order, orders, realm } from "../src/realm.ts";
import { sunlight } from "../src/lighting.ts";

export function naturalQuay(seed = 42, byNight = false) {
  const town=create(seed);
  let recon, established, exploration, noRoute;
  const receipts=[];
  for(let n=0;n<16000;n++) {
    if(n===50)cast(town,1,{x:2,z:0});
    if(n===180)chooseVillagePlan(town,'harbor');
    if(town.level>=3&&!town.realm)realm(town);
    if(n%10===0){
      const w=request(town);
      if(w&&!w.pending&&[0,2,3].includes(w.i))
        cast(town,w.i,w.target??(w.i===3?town.people.find(p=>p.job==='Construit'):null)??{x:0,z:0});
      const r=town.realm;
      if(r){
        const coast=r.lands[1];
        const day=sunlight(town.t);
        if(town.level===3&&day>.84&&!town.sites.some(b=>b.fire))
          exploration??=structuredClone(town);
        if(!recon&&!r.ships.some(f=>f.god===0&&f.mission==='explore')){
          for(const l of r.lands.filter(l=>!l.known).sort((a,b)=>a.id-b.id)){
            if(!orders(town,l.id).some(o=>o.id==='explore'&&!o.reason))continue;
            order(town,l.id,'explore');recon=l.id;break;
          }
        }
        if(!established&&coast.owner===-1&&orders(town,coast.id).some(o=>o.id==='settle'&&!o.reason)){
          order(town,coast.id,'settle');established=true;
        }
        if(town.level===4&&coast.owner===0&&!town.sites.some(b=>b.fire)&&
           (byNight?day<.27:day>.84)&&orders(town,coast.id).some(o=>o.id==='route'&&!o.reason)) {
          noRoute=structuredClone(town);
          order(town,coast.id,'route');
          const route=structuredClone(town);
          while(receipts.length===0&&town.t<route.t+450){tick(town);advance(town,c=>receipts.push(c));}
          if(receipts.length===1)return {exploration,noRoute,route,seed,receipt:receipts[0], receiptTick:town.t};
          throw Error("Le trajet réel n’a pas livré sa cargaison.");
        }
      }
    }
    tick(town);advance(town);
  }
  throw Error('Aucun quai commercial naturel '+seed);
}
