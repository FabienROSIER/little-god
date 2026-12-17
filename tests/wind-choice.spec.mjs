import { expect, test } from "@playwright/test";
import { create } from "../src/sim.ts";

test("Le Vent annonce le nouveau foyer et attend le choix du joueur", async ({
  browser,
  baseURL,
}) => {
  const page = await browser.newPage({
    viewport: { width: 844, height: 390 },
    hasTouch: true,
  });
  const town = create(42);
  town.glory = 51;
  town.event = 99999;
  town.sites = town.sites.filter(
    (site) => Math.hypot(site.x, site.z - 1.75) > 3.2,
  );
  town.sites.push(
    { kind: "Maison", x: 0, z: 1.75, fire: 200, built: 1, tier: 1, stock: 10 },
    { kind: "Arbre", x: 1.75, z: 1.75, fire: 0, built: 1, tier: 1, stock: 10 },
  );
  await page.addInitScript(
    (state) => localStorage.setItem("little-god-v1", JSON.stringify(state)),
    town,
  );
  await page.goto(baseURL);
  await page.getByRole("button", { name: "Continuer" }).tap();
  const wind = page
    .locator("nav")
    .getByRole("button", { name: "Vent", exact: true });
  await wind.tap();
  await page.touchscreen.tap(422, 172);
  const panel = page.getByRole("dialog", { name: "Vent près d’un feu" });
  await expect(panel).toBeVisible({ timeout: 5000 });
  await expect(panel).toContainText(/arbre/i);
  await expect(panel).toHaveAccessibleDescription(/propagera vers : arbre/i);
  await expect(panel.getByRole("button", { name: "Retour" })).toBeFocused({
    timeout: 5000,
  });
  await expect(
    panel.getByRole("button", { name: /Préparer la pluie/ }),
  ).toBeVisible();
  const state = () =>
    page.evaluate(() => {
      window.dispatchEvent(new Event("pagehide"));
      const s = JSON.parse(localStorage.getItem("little-god-v1"));
      return {
        casts: s.casts,
        house: s.sites.find((b) => b.x === 0 && b.z === 1.75).fire,
        tree: s.sites.find((b) => b.x === 1.75 && b.z === 1.75).fire,
      };
    });
  const armed = await state();
  expect(armed.casts).toBe(0);
  expect(armed.house).toBeGreaterThan(0);
  expect(armed.tree).toBe(0);
  await panel.getByRole("button", { name: "Retour" }).tap();
  expect((await state()).casts).toBe(0);
  expect((await state()).tree).toBe(0);
  await page.touchscreen.tap(422, 172);
  await expect(panel).toBeVisible();
  await panel.getByRole("button", { name: /Souffler quand même/ }).tap();
  const cast = await state();
  expect(cast.casts).toBe(1);
  expect(cast.house).toBe(0);
  expect(cast.tree).toBeGreaterThan(0);
  await page.close();
});
