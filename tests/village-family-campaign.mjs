import { cast, create, request, tick } from "../src/sim.ts";
import { sunlight } from "../src/lighting.ts";
export function villageFamilyCampaign(seed=42,wantedNight=false) {
  const town=create(seed);
  for(let n=0;n<24500;n++) {
    if(n===50)cast(town,1,{x:2,z:0});
    if(n%10===0){
      const w=request(town);
      if(w&&!w.pending&&[0,2,3].includes(w.i))
        cast(town,w.i,w.target??(w.i===3?town.people.find(p=>p.job==='Construit'):null)??{x:0,z:0});
    }
    const day=sunlight(town.t);
    if(town.level===3&&(wantedNight?day<.27:day>.93)&&
      ['Maison','Champ','Sanctuaire'].every(kind=>town.sites.some(b=>b.kind===kind&&b.built===1&&!b.fire))&&
      !town.sites.some(b=>b.fire||b.kind==='Maison'&&b.built<1))return town;
    tick(town);
  }
  throw Error('Aucun vrai village '+seed);
}
