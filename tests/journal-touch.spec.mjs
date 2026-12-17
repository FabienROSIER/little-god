import { test, expect } from "@playwright/test";
import { cast, create, request, tick } from "../src/sim.ts";

for (const width of [320, 390, 844]) {
  test(`Les Chroniques restent accessibles pendant la mise à jour d’une prière (${width}px)`, async ({
    browser,
    baseURL,
  }) => {
    const village = create(42);
    cast(village, 0, { x: 0, z: 0 });
    for (let i = 0; i < 80; i++) tick(village);
    expect(request(village)?.i).toBe(1);

    const page = await browser.newPage({
      viewport: { width, height: width === 844 ? 390 : 844 },
      hasTouch: true,
    });
    try {
      await page.addInitScript(
        (saved) => localStorage.setItem("little-god-v1", JSON.stringify(saved)),
        village,
      );
      await page.goto(baseURL);
      await expect(page.locator("#resume")).toBeEnabled({ timeout: 45000 });
      const cdp = await page.context().newCDPSession(page);
      // Capture the position as resume paints the HUD, before further simulation ticks.
      const point = await page.locator("#resume").evaluate((resume) => {
        resume.click();
        const journal = document.querySelector("#journal");
        const bounds = journal.getBoundingClientRect();
        return {
          x: Math.floor(bounds.right - 8),
          y: Math.floor(bounds.bottom - 8),
          wish: journal.classList.contains("wish"),
        };
      });
      expect(point.wish).toBe(true);
      // A touch held through the update must still open the journal on release.
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: [{ x: point.x, y: point.y }],
      });
      await expect(page.locator("#journal")).toHaveText("Chroniques");
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchEnd",
        touchPoints: [],
      });
      await expect(page.locator("dialog")).toBeVisible({ timeout: 3500 });
      await expect(page.locator("dialog article")).toContainText("Pluie");
    } finally {
      await page.close();
    }
  });
}
