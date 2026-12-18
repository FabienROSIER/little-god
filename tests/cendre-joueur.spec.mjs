import {test,expect} from "@playwright/test";
import {nativeCinderPort} from "./fixtures/cendre-campaign.mjs";

const key="little-god-v1";
async function saved(page) {
  return page.evaluate(key=>{dispatchEvent(new Event("pagehide"));return JSON.parse(localStorage.getItem(key));},key);
}
function farm(s,id) { return s.realm.lands[id].town.sites.find(x=>x.cinder); }
async function open(page) {
  await page.getByRole("button",{name:"Continuer",exact:true}).tap({timeout:45000});
  if (await page.locator("#pause").getAttribute("aria-label") !== "Reprendre") await page.locator("#pause").tap({timeout:10000});
  await page.locator("#archipel").tap({timeout:10000});
}
async function inspect(page,id) {
  const island=page.locator("#land-"+id);
  if(await island.getAttribute("aria-pressed") !== "true") await island.tap({timeout:10000});
  const visit=page.locator("#info").getByRole("button",{name:"Visiter l’île",exact:true});
  await expect(visit).toBeInViewport({ratio:1});
  await visit.tap({timeout:10000});
}
for (const viewport of [{width:320,height:568},{width:568,height:320},{width:844,height:390}]) {
  test("Cendre : le champ aperçu se dégage sans crédit immédiat puis produit · "+viewport.width,
    async ({browser,baseURL},info)=>{
      const [s,l]=nativeCinderPort(viewport.width===568?7:1);
      const page=await browser.newPage({viewport,hasTouch:true,isMobile:true});
      const brief=page.locator("[data-cindre]");
      const errors=[];
      page.on("pageerror",e=>{errors.push(e.message);console.error("Page Cendre",e.message);});
      try {
        await page.addInitScript(({key,s})=>{if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(s));},{key,s});
        await page.goto(baseURL);
        await open(page);
        await page.locator("#land-"+l.id).tap({timeout:10000});
        await expect(brief).toHaveAttribute("data-state","covered");
        await expect(brief).toContainText("La cendre recouvre encore la terrasse");
        await expect(brief.getByRole("button",{name:/Dégager/})).toHaveCount(0);
        await inspect(page,l.id);
        const rain=brief.getByRole("button",{name:/Dégager l’ancien champ/});
        await expect(brief).toHaveAttribute("data-state","covered");
        await expect(rain).toBeInViewport({ratio:1});
        await expect(rain).toContainText("12 énergie");
        await expect(brief.getByText("Récoltes locales",{exact:true})).toBeInViewport({ratio:1});
        const hit=await rain.evaluate(el=>{const b=el.getBoundingClientRect();return b.height>=44 && el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2));});
        expect(hit).toBe(true);
        await page.screenshot({path:info.outputPath("cendre-couverte.png")});
        const pre=await saved(page);
        await rain.tap({timeout:10000});
        await expect(brief).toHaveAttribute("data-state","building");
        await expect(rain).toHaveCount(0);
        const post=await saved(page);
        expect(post.energy).toBe(pre.energy-12);
        expect(post.food).toBe(pre.food);
        expect(post.realm.lands[l.id].town.food).toBe(pre.realm.lands[l.id].town.food);
        expect(post.realm.victories).toEqual(pre.realm.victories);
        expect(farm(post,l.id).ash).toBeUndefined();
        expect(farm(post,l.id).built).toBeLessThan(1);
        await page.screenshot({path:info.outputPath("cendre-chantier.png")});
        if(viewport.width===320) {
          await page.reload();
          await open(page);
          await inspect(page,l.id);
          await expect(brief).toHaveAttribute("data-state","building");
          await expect(rain).toHaveCount(0);
          const speed=page.locator("#seaSpeed");
          for(let t=0;t<3&&!((await speed.textContent()).includes("×4"));t++)await speed.tap({timeout:10000});
          await expect(speed).toHaveText("×4");
          if(await page.locator("#seaPause").getAttribute("aria-label")==="Reprendre") await page.locator("#seaPause").tap({timeout:10000});
          await expect(brief).toHaveAttribute("data-state","harvest",{timeout:45000});
          await expect(brief).toContainText("La récolte reste sur l’île");
          await page.screenshot({path:info.outputPath("cendre-recolte.png")});
        }
        expect(errors).toEqual([]);
      } finally {await page.close();}
    });
}
