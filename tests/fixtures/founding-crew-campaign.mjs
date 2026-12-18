import { cast, chooseVillagePlan, create, request, tick } from '../../src/sim.ts';
import { advance, orders, realm } from '../../src/realm.ts';
import { dist, height } from '../../src/world.ts';
function natureOrder(s, id, key) {
  const action = orders(s, id).find(a => a.id === key && !a.reason);
  if (!action) return false;
  action.execute();
  return true;
}

/** Real campaign as seen just before its very first affordable colonial departure.
 * No patches, fake stocks, hand-edited residents, or silent charge of a blessing.
 * Faithful replay: first choice is N3+recon; order of scout and prayer matters. */
export function foundingCrewCampaign(seed = 20) {
  const town = create(seed);
  for (let i=0; i<5000; i++) {
    if (i===50) cast(town,1,{x:2,z:0});
    if (i===180) chooseVillagePlan(town,'harbor');
    if (i%10===0) {
      const w=request(town);
      if (w && !w.pending && [0,2,3].includes(w.i))
        cast(town,w.i,w.target??(w.i===3?town.people.find(p=>p.job==='Construit'):null)??{x:0,z:0});
      if (town.level>=3&&!town.realm) realm(town);
      const chart=town.realm;
      if (chart) {
        if (!chart.ships.some(f=>f.god===0&&f.mission==='explore'))
          chart.lands.filter(l=>!l.known)
            .sort((a,b)=>Math.hypot(a.x,a.z)-Math.hypot(b.x,b.z)||a.id-b.id)
            .some(l=>natureOrder(town,l.id,'explore'));
        const destination=chart.lands.find(l=>l.id&&l.known&&l.owner<0&&orders(town,l.id).some(o=>o.id==='settle'&&!o.reason));
        if (destination) {
          // A real resident who can be targeted in the village. No cast in this fixture.
          const aim=town.people.map((p,j)=>({p,j,h:town.people.filter(c=>dist(c,p)<4).length}))
            .filter(c=>height(town.seed,c.p.x,c.p.z)>=.1)
            .sort((a,b)=>Math.abs(a.h-5)-Math.abs(b.h-5)||b.h-a.h)[0]?.p;
          return {town, destination, aim};
        }
      }
    }
    tick(town);advance(town);
  }
  throw Error('Aucune fondation disponible dans cette partie.');
}
