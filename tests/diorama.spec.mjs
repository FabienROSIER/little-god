import { test, expect } from "@playwright/test";
import { create } from "../src/sim.ts";

for (const [view, width, height] of [
  ["paysage", 844, 390],
  ["portrait", 360, 800],
]) {
  test(
    "Diorama : pouvoirs et commandes lisibles en " + view,
    async ({ browser, baseURL }) => {
      const page = await browser.newPage({
        viewport: { width, height },
        hasTouch: true,
      });
      const town = create(42);
      town.level = 3;
      town.food = 25;
      town.event = 99999;
      town.sites.push({
        kind: "Sanctuaire",
        x: 0.1,
        z: -1.6,
        built: 1,
        stock: 0,
        tier: 0,
        fire: 0,
      });
      await page.addInitScript(
        (s) => localStorage.setItem("little-god-v1", JSON.stringify(s)),
        town,
      );
      await page.goto(baseURL);
      await page.getByRole("button", { name: "Continuer" }).tap();
      await page.locator("#pause").tap();
      const tile = page.getByRole("button", {
        name: "Végétation",
        exact: true,
      });
      await expect(tile).toBeVisible();
      if (view === "portrait") {
        const shortcut = tile.locator(".power-short");
        await expect(shortcut).toBeVisible();
        await expect(shortcut).toHaveText("Plantes");
        const bounds = await tile.boundingBox();
        expect(bounds.height).toBeGreaterThanOrEqual(44);
        expect(bounds.width).toBeGreaterThanOrEqual(44);
      } else {
        const hint = await page.locator("#hint").boundingBox();
        const energy = await page.locator("#energy").boundingBox();
        expect(
          Math.abs(hint.y + hint.height / 2 - (energy.y + energy.height / 2)),
        ).toBeLessThan(3);
        expect(hint.x + hint.width).toBeLessThanOrEqual(energy.x);
      }
      await page.screenshot({ path: "captures/diorama-" + view + ".png" });
      await page.close();
    },
  );
}
