import { test, expect } from "@playwright/test";
import { advance, orders, realm } from "../src/realm.ts";
import { cast, chooseVillagePlan, create, request, tick } from "../src/sim.ts";

// Seed 3 has already charted Miel; surveying Azur earns the actual first-landing priority.
function twoKnownShores(seed, target) {
  const town=create(seed);
  let recon=false;
  for (let i=0; i<5000; i++) {
    if (i===50) cast(town,1,{x:2,z:0});
    if (i===180) chooseVillagePlan(town,"harbor");
    if (town.level>=3&&!town.realm) realm(town);
    const r=town.realm;
    if(r&&!recon){
      const o=orders(town,target).find(o=>o.id==="explore"&&!o.reason);
      if(o){o.execute(); recon=true;}
    }
    if(town.level===3 && r?.landingPriority?.land===target
      && orders(town,1).some(o=>o.id==="settle"&&!o.reason)
      && town.food>=35 && town.stone>=9 && town.wood>=29) return town;
    if(i%10===0){
      const wish=request(town);
      if(wish?.i===0||wish?.i===2) cast(town,wish.i,wish.target??{x:0,z:0});
    }
    tick(town); advance(town);
  }
  throw Error("Deux rivages fondables absents");
}

test("La confirmation nomme seulement la côte connue dont le départ fait perdre la priorité", async ({ browser, baseURL }) => {
  const town=twoKnownShores(3,2);
  const page=await browser.newPage({viewport:{width:320,height:568},hasTouch:true,isMobile:true});
  const readSave=()=>page.evaluate(()=>localStorage.getItem("little-god-v1"));
  try {
    await page.addInitScript(s=>localStorage.setItem("little-god-v1",JSON.stringify(s)),town);
    await page.goto(baseURL);
    await page.getByRole("button",{name:"Continuer"}).tap();
    await page.locator("#pause").tap();
    await page.locator("#archipel").tap();
    await page.locator("#land-1").tap();
    const before=await readSave();
    await page.locator("[data-action=settle]").tap();
    const confirm=page.getByRole("dialog",{name:"Miel"});
    await expect(confirm).toContainText("Tu renonces à ta priorité sur Azur.");
    await expect(confirm).toContainText("Un rival pourra s’y établir.");
    await confirm.getByRole("button",{name:"Retour"}).tap();
    expect(await readSave()).toBe(before);
    await page.locator("#land-2").tap();
    await page.locator("[data-action=settle]").tap();
    const reserved=page.getByRole("dialog",{name:"Azur"});
    await expect(reserved).not.toContainText("Tu renonces");
    await reserved.getByRole("button",{name:"Retour"}).tap();
    expect(await readSave()).toBe(before);
    await page.locator("#land-1").tap();
    await page.locator("[data-action=settle]").tap();
    await confirm.getByRole("button",{name:"Confirmer"}).tap();
    const next=JSON.parse(await readSave());
    expect(next.realm.landingPriority).toBe(null);
    expect(next.realm.ships.some(f=>f.mission==="colonize"&&f.god===0&&f.to===1)).toBe(true);
  } finally {await page.close();}
});
