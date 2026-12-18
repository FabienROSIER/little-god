import { test, expect } from "@playwright/test";
import { cast, chooseVillagePlan, create, tick } from "../src/sim.ts";
import { realm } from "../src/realm.ts";
import { earlyFoundationCampaign } from "./fixtures/early-foundation-campaign.mjs";

function firstPort(){
  const town=create(42);
  while(town.level<3&&town.t<5_000){
    if(town.t===50)cast(town,1,{x:2,z:0});
    if(town.t===180)chooseVillagePlan(town,"harbor");
    tick(town);
  }
  expect(town.level).toBe(3);
  realm(town);
  return town;
}
async function load(page,baseURL,state){
  await page.addInitScript(saved=>{
    localStorage.setItem("little-god-v1",JSON.stringify(saved));
  },state);
  await page.goto(baseURL);
  await page.locator("#resume").tap();
  await page.locator("#pause").tap();
}
for(const viewport of [{width:320,height:568},{width:844,height:390}]){
  test("Le prochain objectif et son vrai manque sont lisibles · "+viewport.width, async ({browser,baseURL}, info)=>{
    const page=await browser.newPage({viewport,hasTouch:true,isMobile:true});
    try{
      await load(page,baseURL,create(42));
      const goal=page.locator("#village");
      await expect(goal).toContainText("Former un hameau");
      await expect(goal).toContainText("2/3 maisons");
      await expect(goal).toBeInViewport({ratio:1});
      await goal.tap();
      const dlg=page.getByRole("dialog");
      await expect(dlg).toContainText("Former un hameau");
      await expect(dlg).toContainText("Manque pour un chantier : 5 bois et 2 pierres");
      await expect(dlg).toContainText("Les habitants construisent seuls");
      await page.screenshot({path:info.outputPath("objectif-hameau.png")});
    }finally{await page.close();}
  });
  test("Rechercher une terre puis choisir une fondation, sans achat automatique · "+viewport.width,async ({browser,baseURL},info)=>{
    const page=await browser.newPage({viewport,hasTouch:true,isMobile:true});
    const save=()=>page.evaluate(()=>localStorage.getItem("little-god-v1"));
    try{
      await load(page,baseURL,firstPort());
      await page.locator("#archipel").tap();
      const toolbar=page.locator("#report"), bar=page.locator("#bar");
      await expect(toolbar).toContainText("Explorer");
      await expect(bar.locator("button:visible")).toHaveCount(4);
      for(const button of await bar.locator("button:visible").all())
        await expect(button).toBeInViewport({ratio:1});
      await toolbar.tap();
      const plan=page.locator("[data-campaign-goal]");
      await expect(plan).toContainText("Reconnaître une île voilée");
      await expect(plan).toContainText("4 bois · 4 vivres");
      const before=await save();
      await plan.getByRole("button",{name:"Repérer une terre voilée"}).tap();
      await expect(page.locator("#info")).toContainText("Terre inconnue");
      expect(await save()).toBe(before);
      const target=page.locator('[data-action="explore"]');
      await expect(target).toBeEnabled();
      await page.screenshot({path:info.outputPath("objectif-reconnaissance.png")});
    }finally{await page.close();}
  });
}
test("Fonder avant le niveau 4 et les cinq victoires restent facultatifs",async ({browser,baseURL})=>{
  const page=await browser.newPage({viewport:{width:320,height:568},hasTouch:true,isMobile:true});
  try{
    const {town}=earlyFoundationCampaign(42,"field");
    await load(page,baseURL,town);
    await page.locator("#archipel").tap();
    await expect(page.locator("#report")).toContainText("Fonder");
    await page.locator("#report").tap();
    const plan=page.locator("[data-campaign-goal]");
    await expect(plan).toContainText("Fonder une colonie ou garder ses habitants");
    await expect(plan).toContainText("18 bois · 24 vivres · 6 pierres");
    await expect(plan).toContainText("5 habitants partent");
  }finally{await page.close();}
});
