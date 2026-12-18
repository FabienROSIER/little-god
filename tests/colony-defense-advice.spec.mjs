import { test, expect } from "@playwright/test";
import { firstColonyRaid } from "./fixtures/colony-defense.mjs";

async function hitInPanel(locator) {
  return locator.evaluate((el) => {
    const panel = el.closest("#info");
    const frame = panel.getBoundingClientRect();
    const b = el.getBoundingClientRect();
    const x = b.left + b.width / 2;
    const y = b.top + b.height / 2;
    return {
      x,
      y,
      available:
        panel.scrollTop === 0 &&
        b.top >= frame.top &&
        b.bottom <= frame.bottom &&
        el.contains(document.elementFromPoint(x, y)),
    };
  });
}

test("Miel : le conseil visible au toucher conduit à un vrai raid repoussé", async ({
  browser,
  baseURL,
}) => {
  const town = firstColonyRaid();
  const page = await browser.newPage({
    viewport: { width: 320, height: 640 },
    hasTouch: true,
    isMobile: true,
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  try {
    await page.addInitScript((state) => {
      localStorage.setItem("little-god-v1", JSON.stringify(state));
    }, town);
    await page.goto(baseURL);
    await expect(page.locator("#resume")).toBeEnabled({ timeout: 45000 });
    await page.evaluate(() => {
      document.querySelector("#resume").click();
      document.querySelector("#pause").click();
    });
    await page.locator("#archipel").tap();
    const panel = page.locator("#info");
    await expect(panel.getByRole("heading", { name: "Miel" })).toBeVisible();
    await expect(panel.locator(".danger")).toContainText(
      "Raid favori · 32 contre 14",
    );
    const action = panel.locator("[data-action=defend]");
    const advice = panel.locator(".defense-advice");
    const hit = await hitInPanel(action);
    if (!(await advice.count())) {
      console.log("Point tactile avant conseil (320 × 640):", hit);
      await page.screenshot({
        path: "captures/conseil-defense-avant.png",
        animations: "disabled",
      });
    }
    await expect(advice).toContainText(/Renforts.*suffisent/);
    await expect(
      panel.locator(".voyage").filter({ hasText: "Invasion" }),
    ).toContainText("Débarquement dans 17 s");
    await expect(action).toHaveCount(1);
    await expect(action).toBeEnabled();
    expect(hit.available, "bouton réel cliquable sans défilement").toBe(true);
    console.log("Point tactile avec conseil (320 × 640):", hit);
    const snapshot = () =>
      page.evaluate(() => JSON.parse(localStorage.getItem("little-god-v1")));
    const before = await snapshot();
    await page.screenshot({
      path: "captures/conseil-defense-320.png",
      animations: "disabled",
    });
    await page.touchscreen.tap(hit.x, hit.y);
    await expect(panel.locator(".safe")).toContainText("14 contre 14");
    await expect(advice).toHaveCount(0);
    const after = await snapshot();
    expect(after.stone).toBe(before.stone - 10);
    expect(after.food).toBe(before.food - 12);
    expect(after.realm.ships.length).toBe(before.realm.ships.length);
    await page.screenshot({
      path: "captures/conseil-defense-applique-320.png",
      animations: "disabled",
    });
    await page.locator("#seaSpeed").tap();
    await page.locator("#seaSpeed").tap();
    await page.locator("#seaPause").tap();
    await expect(panel.locator(".safe")).toHaveCount(0, { timeout: 30000 });
    await page.locator("#seaPause").tap();
    await expect(panel.getByText(/^Colonie ·/)).toBeVisible();
    await page.locator("#dispatch").tap();
    await expect(page.locator("dialog[open]")).toContainText(
      "Miel · Assaut de Sylva repoussé.",
    );
    expect(errors).toEqual([]);
  } finally {
    await page.close();
  }
});
