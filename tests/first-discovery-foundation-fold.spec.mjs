import { expect, test } from "@playwright/test";
import { cast, chooseVillagePlan, create, request, tick } from "../src/sim.ts";

function realPort() {
  const town = create(1);
  for (let turn = 0; turn < 1500; turn++) {
    if (turn === 50) cast(town, 1, {x: 2, z: 0});
    if (turn === 180) chooseVillagePlan(town, "harbor");
    if (turn % 10 === 0) {
      const desire = request(town);
      if (desire?.i === 0 || desire?.i === 2)
        cast(town, desire.i, desire.target ?? {x: 0, z: 0});
    }
    tick(town);
    if (town.level === 3 && town.wood >= 16 && town.people.length < 12)
      return town;
  }
  throw Error("Le village naturel n’a pas préparé son premier départ.");
}

async function touch(page, button) {
  const b = await button.boundingBox();
  expect(b).not.toBeNull();
  const x = b.x + b.width / 2, y = b.y + b.height / 2;
  expect(await button.evaluate((e, [x, y]) =>
    e.contains(document.elementFromPoint(x, y)), [x, y])).toBe(true);
  await page.touchscreen.tap(x, y);
}

for (const viewport of [{width: 320, height: 568}, {width: 568, height: 320}]) {
  test("La première côte montre ce qui bloque la fondation sans empêcher un autre voyage · " +
      viewport.width, async ({browser, baseURL}, info) => {
    const town = realPort();
    const page = await browser.newPage({viewport, hasTouch: true, isMobile: true});
    try {
      await page.addInitScript(t => localStorage.setItem("little-god-v1", JSON.stringify(t)), town);
      await page.goto(baseURL);
      await expect(page.getByRole("button", {name:"Continuer"})).toBeEnabled({timeout:45_000});
      await page.evaluate(() => {
        document.querySelector("#resume").click();
        document.querySelector("#pause").click();
      });
      await touch(page, page.locator("#archipel"));
      await touch(page, page.locator("#seaSpeed"));
      await touch(page, page.locator("#seaSpeed"));
      const panel = page.locator("#info");
      await touch(page, page.getByRole("button", {name:"Explorer la brume 2", exact:true}));
      await expect(panel.getByRole("heading", {name:"Terre inconnue"})).toBeVisible();
      const explorer = panel.getByRole("button", {name:/^Explorer.*4 bois/});
      await touch(page, explorer);
      await expect(panel).toContainText("L’île se dévoile à l’arrivée du navire.");
      await touch(page, page.locator("#seaPause"));
      await expect(panel.getByRole("heading", {name:"Falaises"})).toBeVisible({timeout:18_000});
      await touch(page, page.locator("#seaPause"));
      const founding = panel.getByRole("button", {name:/^Fonder une colonie/});
      await expect(founding).toHaveCount(1);
      await expect(founding).toBeDisabled();
      await expect(founding).toContainText("12 habitants requis");
      await expect(founding).toContainText("18 bois · 24 vivres · 6 pierres");
      await expect(founding).toBeInViewport({ratio:1});
      expect(await founding.evaluate(e => {
        const panel=e.closest("#info"), box=panel.getBoundingClientRect();
        const text=e.querySelector("small").firstChild, i=text.textContent.indexOf("12 habitants requis");
        const range=document.createRange();range.setStart(text,i); range.setEnd(text,text.length);
        const reason=[...range.getClientRects()];
        return {
          scroll:panel.scrollTop,
          reasonVisible:reason.length>0&&reason.every(r=>r.top>=box.top&&r.bottom<=box.bottom),
          beforeObserver:e.compareDocumentPosition(panel.querySelector('[data-action="zoom"]'))&Node.DOCUMENT_POSITION_FOLLOWING,
        };
      })).toMatchObject({scroll:0, reasonVisible:true, beforeObserver:4});
      const observation = panel.getByRole("button", {name:"Vue rapprochée"});
      await expect(observation).toBeInViewport({ratio:1});
      await expect(page.locator("#report")).toContainText("Fonder");
      await expect(panel).toContainText("Sans route · Caisse possible");
      await page.screenshot({path:info.outputPath("fondation-premier-ecran.png")});
      if (viewport.width === 568) {
        const priority = panel.getByText(/^Priorité de fondation · expire dans/);
        const before = await priority.innerText();
        await page.evaluate(() => document.querySelector("#seaPause").click());
        await observation.focus();
        await expect(priority).not.toHaveText(before);
        await expect(observation).toBeFocused();
        await page.evaluate(() => document.querySelector("#seaPause").click());
      }
      await touch(page, observation);
      await touch(page, panel.getByRole("button", {name:"‹ Carte de l’archipel"}));
      await expect(founding).toBeInViewport({ratio:1});
      await expect(observation).toBeInViewport({ratio:1});
      expect(await panel.evaluate(e=>e.scrollTop)).toBe(0);
      // A revealed foreign port keeps its own choices. No founding UI leaks there.
      await touch(page, page.locator("#land-3"));
      await expect(panel.getByRole("button", {name:/^Offrande/})).toBeAttached();
      await expect(founding).toHaveCount(0);
      // Marking one practical next step never consumes a different reconnaissance.
      await touch(page, page.getByRole("button", {name:"Explorer la brume 4", exact:true}));
      await expect(panel.getByRole("heading", {name:"Terre inconnue"})).toBeVisible();
      await expect(founding).toHaveCount(0);
      await touch(page, explorer);
      await expect(panel).toContainText("L’île se dévoile à l’arrivée du navire.");
      await expect(page.locator("#report")).toContainText("Fonder");
      await page.screenshot({path:info.outputPath("deuxieme-exploration.png")});
    } finally { await page.close(); }
  });
}
