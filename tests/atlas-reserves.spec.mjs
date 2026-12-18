import { expect, test } from "@playwright/test";
import { create } from "../src/sim.ts";
import { realm } from "../src/realm.ts";

for (const [view, width, height] of [
  ["portrait", 320, 568],
  ["paysage", 568, 320],
]) {
  test("Les soldes de l’archipel se lisent sans confondre village et colonies : " + view, async ({ browser, baseURL }) => {
    const village = create(1);
    village.level = 3;
    Object.assign(village, { food: 123, wood: 104, stone: 57, energy: 82, glory: 20 });
    const islandMap = realm(village);
    islandMap.gold = 83;
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: true });
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    try {
      await page.addInitScript(saved => localStorage.setItem("little-god-v1", JSON.stringify(saved)), village);
      await page.goto(baseURL);
      await page.locator("#resume").tap();
      await page.locator("#pause").tap();
      await page.locator("#archipel").tap();
      await page.getByRole("button", { name: "Voir une île à explorer" }).tap();
      await expect(page.locator("#info")).toContainText("Terre inconnue");
      const counts = await page.locator("#balance b").allTextContents();
      await page.screenshot({path: "captures/soldes-archipel-" + view + ".png"});
      const balance = page.getByRole("button", { name: "Réserves de l’archipel" });
      await expect(balance).toBeVisible({timeout: 3000});
      const box = await balance.boundingBox();
      expect(box.width).toBeLessThanOrEqual(width - 16);
      expect(await balance.evaluate(b => b.scrollWidth <= b.clientWidth)).toBe(true);
      const center = [box.x + box.width / 2, box.y + box.height / 2];
      expect(await balance.evaluate((b, [x, y]) => b.contains(document.elementFromPoint(x, y)), center)).toBe(true);
      await page.touchscreen.tap(...center);
      const sheet = page.getByRole("dialog", { name: "Réserves de l’archipel" });
      await expect(sheet).toBeVisible();
      await expect(sheet).toContainText("Village de départ");
      await expect(sheet).toContainText("Bois : " + counts[2]);
      await expect(sheet).toContainText("Pierre : " + counts[3]);
      await expect(sheet).toContainText("Or : " + counts[4]);
      await expect(sheet).toContainText("Ferveur : " + counts[6]);
      await expect(sheet).toContainText("La Foi n’est pas une réserve.");
      await expect(sheet).toContainText("Les réserves locales sont dans la fiche de chaque île connue.");
      await page.screenshot({path: "captures/legende-reserves-" + view + ".png"});
      if (view === "paysage") {
        const article = sheet.locator("article");
        const frame = await article.boundingBox();
        const cdp = await page.context().newCDPSession(page);
        const x = Math.round(frame.x + frame.width / 2);
        const y = Math.round(frame.y + frame.height - 15);
        const finger = type => cdp.send("Input.dispatchTouchEvent", {
          type, touchPoints: type === "touchEnd" ? [] : [{ x, y }],
        });
        await finger("touchStart");
        for (let dy = 20; dy <= 120; dy += 20) {
          await cdp.send("Input.dispatchTouchEvent", {
            type: "touchMove", touchPoints: [{ x, y: y - dy }],
          });
        }
        await finger("touchEnd");
        await expect.poll(() => article.evaluate(node => node.scrollTop)).toBeGreaterThan(50);
        await expect(sheet).toBeVisible();
        await page.screenshot({path: "captures/legende-reserves-paysage-defilee.png"});
        await cdp.detach();
      }
      await sheet.getByRole("button", { name: "Retour" }).tap();
      await expect(sheet).toBeHidden();
      await expect(page.locator("#info")).toContainText("Terre inconnue");
      expect(await page.locator("#balance b").allTextContents()).toEqual(counts);
      expect(errors).toEqual([]);
    } finally {
      await page.close();
    }
  });
}
