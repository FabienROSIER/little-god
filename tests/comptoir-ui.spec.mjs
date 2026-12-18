import { expect, test } from "@playwright/test";
import { advance, order, totals } from "../src/realm.ts";
import { tick } from "../src/sim.ts";
import { nativePhase, pulse } from "./fixtures/comptoir-ui-campaign.mjs";

const key = "little-god-v1";
async function saved(page) {
  return page.evaluate(key => {
    window.dispatchEvent(new Event("pagehide"));
    return JSON.parse(localStorage.getItem(key));
  }, key);
}
async function resume(page) {
  await expect(page.getByRole("button", { name: "Continuer" })).toBeEnabled({ timeout: 45_000 });
  await page.evaluate(() => {
    document.querySelector("#resume").click();
    document.querySelector("#pause").click();
  });
  await page.locator("#archipel").tap();
}
async function prepare(page, baseURL, initial) {
  await page.addInitScript(({key, initial}) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(initial));
  }, {key,initial});
  await page.goto(baseURL);
  await resume(page);
}
function ledger(s) {
  return [s.wood, s.realm.gold, s.realm.earned, s.realm.pacts, s.realm.victories,
    totals(s.realm).routes, s.realm.ships.length];
}

for (const viewport of [{ width: 320, height: 568 }, { width: 568, height: 320 }, { width: 844, height: 390 }]) {
  test("Le contrat facultatif se lit, ne paie qu’après confirmation et survit à la reprise · " + viewport.width,
    async ({browser,baseURL}, info) => {
      const fixture = nativePhase(20);
      expect(fixture).toBeTruthy();
      const { s,port } = fixture;
      const page = await browser.newPage({ viewport, hasTouch: true, isMobile: true });
      const panel = page.locator("#info");
      const status = panel.locator("[data-comptoir-status]");
      try {
        await prepare(page, baseURL, s);
        if (viewport.height === 320)
          await page.addStyleTag({ content: "dialog article { font: 600 16px / 1.45 'DejaVu Sans',sans-serif; }" });
        await page.locator("#land-" + port.id).tap();
        const see = panel.getByRole("button", {name:/^Voir le contrat/});
        const orig = await saved(page);
        await expect(see).toBeInViewport();
        await see.tap();
        const dialog = page.getByRole("dialog", { name:"Contrat de comptoir" });
        await expect(dialog).toContainText("14 bois · 8 or");
        await expect(dialog).toContainText("4 caisses au plus");
        await expect(dialog).toContainText(/1re caisse : \d+ s · Fin : \d+ s \(temps de jeu\)/);
        await expect(dialog).toContainText("Ni alliance, ni crédit pour Commerce.");
        expect(ledger(await saved(page))).toEqual(ledger(orig));
        await dialog.getByRole("button", {name:"Retour",exact:true}).tap();
        expect((await saved(page)).realm.comptoir).toBeUndefined();
        if (viewport.width === 844) {
          await page.locator("#seaPause").tap();
          await see.tap();
          const paused = (await saved(page)).realm.time;
          await page.waitForTimeout(1250);
          expect((await saved(page)).realm.time).toBe(paused);
        } else await see.tap();
        const frozen = await saved(page);
        const sign = dialog.getByRole("button",{name:"Signer le contrat"});
        await expect(sign).toBeInViewport({ratio:1});
        await expect(dialog.getByRole("button",{name:"Retour",exact:true})).toBeInViewport({ratio:1});
        const visible = await sign.evaluate(el=>{
          const box=el.getBoundingClientRect();
          return box.height>=44 && document.elementFromPoint(box.x+box.width/2,box.y+box.height/2)===el;
        });
        expect(visible).toBe(true);
        const firstTermsVisible = await dialog.locator("#modal-description").evaluate(el=>{
          const box=el.getBoundingClientRect();
          return el.scrollHeight <= el.clientHeight + 1 && ["14 bois · 8 or","4 caisses au plus","arrêt sans remboursement", "1re caisse", "temps de jeu", "Ni alliance, ni crédit pour Commerce."].every(text=>{
            const node=Array.from(el.childNodes).find(item=>item.nodeType===Node.TEXT_NODE && item.textContent.includes(text));
            if(!node) return false;
            const start=node.textContent.indexOf(text);
            const range=document.createRange();
            range.setStart(node,start);
            range.setEnd(node,start+text.length);
            return [...range.getClientRects()].every(r=>r.top>=box.top-1&&r.bottom<=box.bottom+1);
          });
        });
        expect(firstTermsVisible).toBe(true);
        await page.screenshot({path:info.outputPath("contrat-comptoir.png")});
        await dialog.getByRole("button",{name:"Signer le contrat"}).tap();
        // Inspect before a commercial pulse can interfere with the ledger.
        const charter = JSON.parse(await page.evaluate(key=>localStorage.getItem(key),key));
        expect(charter.wood).toBe(frozen.wood-14);
        expect(charter.realm.gold).toBe(frozen.realm.gold-8);
        expect(charter.realm.comptoir.opened).toBe(frozen.realm.time);
        expect(charter.realm.pacts).toEqual(frozen.realm.pacts);
        expect(charter.realm.earned).toBe(frozen.realm.earned);
        expect(totals(charter.realm).routes).toBe(0);
        expect(charter.realm.ships.filter(f=>f.comptoir)).toHaveLength(0);
        await expect(status).toContainText(port.name);
        await expect(status).toContainText(/Fin dans/);
        await expect(see).toHaveCount(0);
        await page.locator("#land-0").tap();
        await expect(status).toContainText(/Prochaine caisse.*Fin dans/);
        await expect(panel).toContainText("Le comptoir n’est pas une route permanente.");
        await expect(page.locator("#dispatch")).toContainText("Comptoir signé");
        await page.reload();
        await resume(page);
        await page.locator("#land-0").tap();
        await expect(status).toContainText(port.name);
        expect((await saved(page)).realm.comptoir.until).toBe(charter.realm.comptoir.until);
        await page.screenshot({path:info.outputPath("comptoir-actif.png")});
        if (viewport.width === 844) {
          await page.locator("#land-" + port.id).tap();
          const beforeClose = await saved(page);
          await panel.getByRole("button", {name:/^Fermer le comptoir/}).tap();
          const closing = page.getByRole("dialog", {name:"Fermer le comptoir"});
          await expect(closing).toContainText("Aucun remboursement, ni nouveau contrat");
          await closing.getByRole("button", {name:"Retour",exact:true}).tap();
          expect((await saved(page)).realm.comptoir.until).toBe(charter.realm.comptoir.until);
          await panel.getByRole("button", {name:/^Fermer le comptoir/}).tap();
          await closing.getByRole("button", {name:"Confirmer la fermeture"}).tap();
          await expect(status).toContainText("Fermé par ton royaume");
          const closed = await saved(page);
          expect(ledger(closed).slice(0,-1)).toEqual(ledger(beforeClose).slice(0,-1));
          expect(closed.realm.ships).toEqual(beforeClose.realm.ships.filter(f=>!f.comptoir));
          if (beforeClose.realm.ships.some(f=>f.comptoir))
            await expect(status).toContainText("Cargaison annulée");
          expect(closed.realm.comptoir).toBeUndefined();
          expect(closed.realm.comptoirUsed).toBe(true);
          await expect(see).toHaveCount(0);
        }
      } finally { await page.close(); }
    });
}

test("Un vrai raid annule la cargaison et la fiche conserve l’interruption au rechargement",async ({browser,baseURL}, info) => {
  const phase = nativePhase(86);
  expect(phase).toBeTruthy();
  const {s,port}=phase;
  for(let i=0;i<209;i++) pulse(s);
  order(s,port.id,"comptoir");
  expect(s.realm.comptoir).toBeTruthy();
  let saveable;
  const until=s.realm.comptoir.until;
  while(s.realm.comptoir && s.realm.time<until) {
    if(s.realm.ships.some(f=>f.comptoir) &&
       !s.realm.ships.some(f=>f.mission==="raid" && f.to===port.id))
      saveable = structuredClone(s);
    tick(s);advance(s);
  }
  expect(s.realm.history[0]).toContain("Port menacé par un raid");
  expect(saveable).toBeTruthy();
  const page = await browser.newPage({ viewport:{width:320,height:568},hasTouch:true,isMobile:true });
  const status=page.locator("#info [data-comptoir-status]");
  try {
    await prepare(page,baseURL,saveable);
    await page.locator("#land-0").tap();
    await expect(status).toContainText("Prochaine caisse");
    await page.locator("#seaPause").tap();
    await expect(status).toContainText(/Interrompu.*raid.*Cargaison annulée/);
    await page.locator("#seaPause").tap();
    const stopped=await saved(page);
    expect(stopped.realm.comptoir).toBeUndefined();
    expect(stopped.realm.ships.some(f=>f.comptoir)).toBe(false);
    expect(stopped.realm.earned).toBe(saveable.realm.earned);
    await page.reload();
    await resume(page);
    await page.locator("#land-0").tap();
    await expect(status).toContainText(/Interrompu.*raid.*Cargaison annulée/);
    await expect(status).not.toContainText("Prochaine caisse");
    await page.screenshot({path:info.outputPath("comptoir-interrompu.png")});
  } finally {await page.close();}
});

test("Givre : mêmes conditions et réserve expliquée sur un petit écran en paysage", async ({browser,baseURL}, info) => {
  const {s,port}=nativePhase(42,7);
  const page=await browser.newPage({viewport:{width:568,height:320},hasTouch:true,isMobile:true});
  try {
    await prepare(page,baseURL,s);
    await page.addStyleTag({content:"dialog article { font: 600 16px / 1.45 'DejaVu Sans',sans-serif; }"});
    await page.locator("#land-"+port.id).tap();
    await page.locator("#info").getByRole("button",{name:/^Voir le contrat/}).tap();
    const modal=page.getByRole("dialog",{name:"Contrat de comptoir"});
    const terms=modal.locator("#modal-description");
    await expect(terms).toContainText("6 bois, 6 pierres et 5 or");
    await expect(terms).toContainText("Le surplus n’est pas stocké.");
    await expect(modal.getByRole("button",{name:"Signer le contrat"})).toBeInViewport({ratio:1});
    await expect(modal.getByRole("button",{name:"Retour",exact:true})).toBeInViewport({ratio:1});
    expect(await terms.evaluate(el=>({full:el.scrollHeight<=el.clientHeight+1,height:el.clientHeight,real:el.scrollHeight}))).toMatchObject({full:true});
    await page.screenshot({path:info.outputPath("givre-contrat.png")});
  } finally { await page.close(); }
});
