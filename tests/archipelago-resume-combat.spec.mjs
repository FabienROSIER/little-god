import { expect, test } from "@playwright/test";
import { order } from "../src/realm.ts";
import { prepareSylve, until } from "./fixtures/sylve.mjs";

test.use({
  viewport: { width: 320, height: 640 },
  hasTouch: true,
  isMobile: true,
});

test("Au retour d’une interruption le bouton Combat ouvre l’île annoncée", async ({
  page,
}) => {
  const town = prepareSylve(true);
  expect(order(town, 5, "attack")).toMatch(/Offensive/);
  expect(order(town, 5, "reinforce-3")).toMatch(/Renfort/);
  expect(order(town, 5, "reinforce-1")).toMatch(/Renfort/);
  const attack = town.realm.ships.find((ship) => ship.mission === "attack");
  until(town, attack.arrival + 1);
  // A real campaign with the old coastline, seeded only the first time.
  await page.addInitScript((state) => {
    if (!localStorage.getItem("little-god-v1"))
      localStorage.setItem("little-god-v1", JSON.stringify(state));
  }, town);
  await page.goto("./");
  await page.locator("#resume").tap();
  await page.locator("#pause").tap();
  await page.reload();
  await page.locator("#resume").tap();
  await page.locator("#pause").tap();
  const port = page.locator("#archipel");
  await expect(port).toHaveAccessibleName(/Archipel · Combat à Sylve/);
  await port.tap();
  await expect(page.locator("#land-5")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#info")).toContainText("Appui naval");
});
