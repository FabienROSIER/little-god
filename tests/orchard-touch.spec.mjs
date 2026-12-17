import { test, expect } from "@playwright/test";
import { create } from "../src/sim.ts";

for (const stock of [1, 0.05]) {
  test(`Toucher la couronne basse consulte le verger (${stock >= 1 ? "prêt" : "cueilli"}) sans détourner les sorts`, async ({
    browser,
    baseURL,
  }) => {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
    });
    try {
      const town = create(42),
        villager = town.people[0];
      Object.assign(town, { food: 37, event: 99999, glory: 100 });
      Object.assign(villager, {
        x: 0.62,
        z: 0.5,
        wait: 1000,
        hunger: 0,
        fatigue: 0,
      });
      town.people = [villager];
      town.sites = [
        { x: 0, z: 0.5, kind: "Verger", stock, fire: 0, built: 1, tier: 1 },
        // At the foot of the ray through the crown, not in the orchard's
        // lightning radius. It tells an impact at ground level from a snap.
        {
          x: -0.13,
          z: -2,
          kind: "Arbre",
          stock: 12,
          fire: 0,
          built: 1,
          tier: 1,
        },
        ...town.sites
          .slice(0, 2)
          .map((house, i) => ({ ...house, x: i ? 4 : -4, z: 0 })),
      ];
      await page.addInitScript(
        (saved) => localStorage.setItem("little-god-v1", JSON.stringify(saved)),
        town,
      );
      await page.goto(baseURL);
      await page.locator("#resume").tap();
      const cdp = await page.context().newCDPSession(page);
      const touch = (type, points) =>
        cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points });
      // One vertical drag reaches the lower limit of the actual touch camera.
      await touch("touchStart", [{ x: 295, y: 575 }]);
      await touch("touchMove", [{ x: 295, y: 480 }]);
      await touch("touchEnd", []);
      await page.evaluate(
        () =>
          new Promise((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(resolve)),
          ),
      );

      await page.touchscreen.tap(194, 373);
      await expect(page.locator("aside")).toContainText("Verger · Niveau 1");
      await expect(page.locator("aside")).toContainText(
        "Réserve " + Math.floor(stock),
      );

      // The orchard's foliage is close, but touching the person selects them.
      await page.touchscreen.tap(206, 383);
      await expect(page.locator("aside")).toContainText(villager.name);

      if (stock >= 1) {
        await page.getByRole("button", { name: "Foudre", exact: true }).tap();
        await page.touchscreen.tap(194, 373);
        await expect(page.locator("nav .active")).toHaveCount(0);
        const saved = await page.evaluate(() => {
          window.dispatchEvent(new Event("pagehide"));
          return JSON.parse(localStorage.getItem("little-god-v1"));
        });
        expect(saved.casts).toBe(1);
        expect(saved.sites[0].fire).toBe(0);
        expect(saved.sites[1].fire).toBeGreaterThan(0);
      }
    } finally {
      await page.close();
    }
  });
}
