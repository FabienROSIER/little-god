import test from 'node:test';
import assert from 'node:assert/strict';
import { advance,orders,order,realm,totals } from '../src/realm.ts';
import { create,populate } from '../src/sim.ts';
import { decodeCampaignSnapshot,save } from '../src/save.ts';
import { comptoirReadout, tradeReadout } from '../src/trade-readout.ts';

function neutralOcre(seed=20) {
  const town=create(seed);
  populate(town,17);
  Object.assign(town,{level:4,wood:151,food:90,stone:22});
  const r=realm(town), port=r.lands.find(l=>l.kind===6);
  assert(port.owner>0); port.faith=60; port.known=true;
  r.gold=200;r.next=90000;
  const got=[];
  const until=time=>{while(r.time<time)advance(town,x=>got.push([r.time,x]));};
  return {town,r,port,got,until};
}
test('à ±1 s de la fenêtre, le premier bateau change mais l’offre est exactement de quatre traversées possibles',()=>{
  const results=[];
  for(const phase of [190,199,200,201,209]) {
    const {town,r,port,got,until}=neutralOcre();
    until(phase);
    const buy=orders(town,port.id).find(o=>o.id==='comptoir');
    assert.equal(buy.cost,'14 bois · 8 or');
    assert.match(buy.detail,/4 caisses au plus/i);
    assert.match(buy.detail,/1re caisse : \d+ s · Fin : \d+ s \(temps de jeu\)/);
    assert.match(buy.detail,/Port fermé, perdu ou influence sous 60 % : arrêt sans remboursement/i);
    buy.execute();
    const day=r.comptoir.until;
    until(day+600);
    assert.equal(got.length,4,'phase '+phase+' a changé le plafond');
    assert.equal(r.gold,192+2*Math.floor(r.time/200)+4*10);
    assert.equal(r.earned,0);
    assert.equal(totals(r).routes,0);
    assert.equal(r.comptoir,undefined);
    assert.match(order(town,port.id,'comptoir'),/Concession déjà utilisée/);
    results.push(got[0][0]);
  }
  assert.deepEqual(results,[290,290,490,490,490]);
});
test('le texte pur reconnaît un comptoir et l’ETA réelle sans alliance ni route de titre',()=>{
  const {town,r,port,until}=neutralOcre();
  until(199);
  order(town,port.id,'comptoir');
  assert.equal(port.route,false);
  assert.deepEqual(r.pacts,[]);
  for(const island of [port.id,undefined,0]) {
    const text=tradeReadout(r,island,town.level);
    assert.match(text,/Comptoir.*Ocre/);
    assert.match(text,/Prochaine caisse.*10 or.*10 s de jeu/);
    assert.match(text,/4 caisses au plus/);
    assert.match(text,/Fin.*70 s de jeu/);
    assert.doesNotMatch(text,/après alliance/);
  }
  until(200); assert.equal(r.ships.filter(f=>f.comptoir).length,1);
  until(290);assert.match(tradeReadout(r,port.id,town.level),/3 caisses au plus/);
});
test('à la reprise, dates/lecture conservées sans temps réel ; un raid en mer détruit la caisse, même après reload',()=>{
  const {town,r,port,until}=neutralOcre(86);
  until(199); order(town,port.id,'comptoir');
  until(205);
  const old=tradeReadout(r,0,town.level);
  const ship=r.ships.find(f=>f.comptoir);
  assert(ship);
  const instant=r.time;
  let stored;
  const ls=globalThis.localStorage;
  globalThis.localStorage={getItem:()=>stored,setItem:(_,data)=>stored=data};
  try {
    assert(save(town));
    const s=decodeCampaignSnapshot(stored);
    assert.equal(s.realm.time,instant);
    assert.equal(s.realm.ships.find(f=>f.comptoir).arrival,ship.arrival);
    assert.equal(tradeReadout(s.realm,0,s.level),old);
    const armed=s.realm.lands.find(l=>l.owner>0&&l.owner!==port.owner);
    s.realm.ships.push({from:armed.id,to:port.id,god:armed.owner,mission:'raid',start:instant,arrival:instant+120,end:instant+220,strength:40,boost:0});
    const forecast=tradeReadout(s.realm,0,s.level);
    assert.match(forecast,/menac|raid|interrompu/i);assert.doesNotMatch(forecast,/Prochaine caisse/);
    assert(save(s));
    const after=decodeCampaignSnapshot(stored);
    assert.equal(after.realm.comptoir,undefined);
    assert.equal(after.realm.comptoirUsed,true);
    const receipts=[];
    for(let i=0;i<1000;i++)advance(after,x=>receipts.push(x));
    assert.deepEqual(receipts,[]);
    assert.equal(after.realm.earned,0);
  } finally {globalThis.localStorage=ls;}
});

test('Une interruption en transit reste lisible sur les deux fiches après rechargement', () => {
  const { town, r, port, until } = neutralOcre(86);
  until(199);
  order(town, port.id, 'comptoir');
  until(205);
  const hostilePort = r.lands.find(l => l.owner > 0 && l.owner !== port.owner);
  r.ships.push({ from: hostilePort.id, to: port.id, god: hostilePort.owner, mission: 'raid',
    start: r.time, arrival: r.time + 60, end: r.time + 100, strength: 40, boost: 0 });
  const resumed = decodeCampaignSnapshot(JSON.stringify(town));
  assert.equal(resumed.realm.comptoir, undefined);
  for (const island of [port.id, 0]) {
    const text = tradeReadout(resumed.realm, island, 4);
    assert.match(text ?? '', /Comptoir.*Ocre.*Interrompu.*raid.*Cargaison annulée/);
    assert.doesNotMatch(text, /Prochaine caisse/);
  }
  resumed.realm.lands[port.id].known = false;
  assert.equal(comptoirReadout(resumed.realm, 0), undefined);
});

test('Une caisse modifie le trésor même sans observateur visuel', () => {
  const { town, r, port } = neutralOcre();
  assert.match(order(town, port.id, 'comptoir'), /Comptoir signé/);
  while (r.time < 900) advance(town);
  assert.equal(r.gold, 200 - 8 + 4 * 2 + 4 * 10);
  assert.equal(r.earned, 0);
});
