import { expect, test } from "@playwright/test";
import { replayOpeningWinner } from "./fixtures/replay-opening-campaign.mjs";

for (const [seed, viewport, destination, port, laterGod] of [
  [2, { width: 320, height: 568 }, "Miel", "Falaises", "Sylva"],
  [7, { width: 568, height: 320 }, "Falaises", "Ocre", "Kharos"],
]) {
  test(`Étudier l’autre départ d’une vraie victoire sans toucher au royaume · ${viewport.width}`, async ({ browser, baseURL }, info) => {
    const page = await browser.newPage({ viewport, hasTouch: true });
    const read = () => page.evaluate(() => localStorage.getItem("little-god-v1"));
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    try {
      const fixture = replayOpeningWinner(seed);
      expect(fixture.realm.victories).toEqual(["Foi"]);
      expect(fixture.turningPoint?.snapshot.realm.lands[3].name).toBe(port);
      await page.addInitScript(saved => {
        if (!localStorage.getItem("little-god-v1")) localStorage.setItem("little-god-v1", JSON.stringify(saved));
      }, fixture);
      await page.goto(baseURL);
      await page.locator("#resume").tap();
      await page.locator("#pause").tap();
      await page.locator("#archipel").tap();
      await page.locator("#report").tap();
      const panel = page.locator("#info");
      await expect(panel.locator("h2")).toHaveText("Victoire · Foi");
      const original = await read();
      await panel.getByRole("button", { name: "Et si… ?" }).tap();
      const modal = page.getByRole("dialog");
      await expect(modal).toContainText(`Au lieu de fonder ${destination}`);
      await expect(modal).toContainText(`une offrande de bienvenue à ${port} (14 vivres · 5 or)`);
      await expect(modal).not.toContainText(laterGod);
      await expect(modal).toContainText("Ton royaume reste intact");
      await page.screenshot({path: info.outputPath("bifurcation-avant-choix.png")});
      const start = modal.getByRole("button", { name: "Essayer cette bifurcation" });
      const onScreen = await start.evaluate(el => {
        const bounds = el.getBoundingClientRect();
        return bounds.top >= 0 && bounds.bottom <= innerHeight && bounds.left >= 0 && bounds.right <= innerWidth &&
          el.contains(document.elementFromPoint(bounds.x + bounds.width/2, bounds.y + bounds.height/2));
      });
      expect(onScreen).toBe(true);
      await start.tap();
      await expect(page).toHaveURL(/#bifurcation$/);
      await expect(panel.locator("h2")).toHaveText(destination);
      expect(await read()).toBe(original);
      await page.locator("#land-3").tap();
      await expect(panel.locator("h2")).toHaveText(port);
      const offering = panel.getByRole("button", { name: /Offrande.*caisse de bienvenue/ });
      await expect(offering).toBeEnabled();
      await offering.tap();
      await expect(page.locator("#notice")).toContainText(`Caisse de bienvenue de ${port} · en mer`);
      expect(await read()).toBe(original);
      expect(errors).toEqual([]);
    } finally { await page.close(); }
  });
}
