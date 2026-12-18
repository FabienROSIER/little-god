import { test, expect } from "@playwright/test";
import { foundingCrewCampaign } from "./fixtures/founding-crew-campaign.mjs";
import { cast } from "../src/sim.ts";
import { foundingCrews } from "../src/realm.ts";

for(const [width,height,plan] of [[320,568,"send"],[844,390,"keep"]]){
  test("Choisir ses cinq pionniers sans dépenser avant le départ · "+width,async({browser,baseURL},info)=>{
    // A real 17-second window on seed 18. The first G20 offer correctly
    // disappears once builders use its wood; that boundary belongs in model tests.
    const {town,destination,aim}=foundingCrewCampaign(18);
    expect(cast(town,3,aim)).toBe(true);
    const choices=foundingCrews(town,destination.id);
    const page=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true});
    const read=()=>page.evaluate(()=>localStorage.getItem("little-god-v1"));
    const errors=[];
    page.on("pageerror", e=>errors.push(String(e)));
    try {
      await page.addInitScript(saved=>{
        if(!localStorage.getItem("little-god-v1"))
          localStorage.setItem("little-god-v1",JSON.stringify(saved));
      },town);
      await page.goto(baseURL);
      await page.getByRole("button",{name:"Continuer"}).tap();
      await page.locator("#pause").tap();
      await page.locator("#archipel").tap();
      await page.locator("#land-"+destination.id).tap();
      const original=await read(), launch=page.locator("[data-action=settle]");
      await expect(launch).toBeEnabled();
      await launch.tap();
      const dialog=page.getByRole("dialog",{name:destination.name});
      await expect(dialog).toContainText("Qui embarque ?");
      await expect(dialog).toContainText("18 bois · 24 vivres · 6 pierres");
      const button=(key)=>dialog.getByRole("button",{name:new RegExp("^Partir · "+choices[key].blessed+" béni")});
      for(const key of ["send","keep"]){
        await expect(button(key)).toContainText(choices[key].crew.map(p=>p.name).join(", "));
        await expect(button(key)).toBeInViewport({ratio:1});
        expect(await button(key).evaluate(el=>{
          const b=el.getBoundingClientRect();
          return el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2));
        })).toBe(true);
      }
      const back=dialog.getByRole("button",{name:"Retour"});
      await expect(back).toBeInViewport({ratio:1});
      await page.screenshot({path:info.outputPath("equipages-"+width+".png")});
      await back.tap();
      expect(await read()).toBe(original);
      await launch.tap();
      await button(plan).tap();
      await expect(dialog).toBeHidden();
      const after=JSON.parse(await read()), before=JSON.parse(original);
      const f=after.realm.ships.find(f=>f.god===0&&f.mission==="colonize");
      expect(f.to).toBe(destination.id);
      expect(f.founders.map(p=>p.name)).toEqual(choices[plan].crew.map(p=>p.name));
      expect(f.founders.filter(p=>p.bless>0)).toHaveLength(choices[plan].blessed);
      expect(after.turningPoint?.snapshot.people).toHaveLength(before.people.length);
      expect(after.people.length).toBe(before.people.length-5);
      expect([after.wood,after.food,after.stone]).toEqual([before.wood-18,before.food-24,before.stone-6]);
      expect(errors).toEqual([]);
    }finally{await page.close();}
  });
}
