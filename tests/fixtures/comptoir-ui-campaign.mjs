import { advance, orders, realm } from "../../src/realm.ts";
import { cast, chooseVillagePlan, create, request, tick } from "../../src/sim.ts";
const take = (s,id,key) => {
 const o = orders(s,id).find(x => x.id === key && !x.reason);
 if (!o) return false;
 o.execute();
 return true;
};
export function pulse(s) {
 const w=request(s);
 if(s.t%10===0&&w&&!w.pending&&[0,2,3].includes(w.i))
  cast(s,w.i,w.target??(w.i===3?s.people.find(p=>p.job==='Construit'):null)??{x:0,z:0});
 tick(s);advance(s);
}
export function nativePhase(seed, kind=6) {
 const s=create(seed);
 for(let n=0;n<10000;n++) {
  if(n===50)cast(s,1,{x:2,z:0});
  if(n===180)chooseVillagePlan(s,'harbor');
  if(s.level>=3&&!s.realm)realm(s);
  const r=s.realm;
  if(r) {
   const port=r.lands.find(l=>l.kind===kind);
   if(n%10===0) {
    if(!r.ships.some(f=>f.god===0&&f.mission==='explore')) {
      const targets=r.lands.filter(l=>!l.known).sort((a,b)=>
       (a===port?-1:b===port?1:a.id-b.id));
      for(const d of targets)if(take(s,d.id,'explore'))break;
    }
    if(port.owner>0&&port.known&&port.faith<60&&s.food>=14+s.people.length*2&&r.gold>=13)
      take(s,port.id,'aid-welcome')||take(s,port.id,'aid');
   }
   if(s.level>4)break;
   if(s.level===4&&r.time%200===190&&orders(s,port.id).some(o=>o.id==='comptoir'&&!o.reason))
     return {s,port};
  }
  pulse(s);
 }
}
