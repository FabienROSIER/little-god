import { expect, test } from "@playwright/test";
import { advance, order, realm } from "../src/realm.ts";
import { create, tick } from "../src/sim.ts";

test("Le clavier garde la vue rapprochée lorsque les vivres arrivent", async ({ page }) => {
  const town = create(42);
  for (let i = 0; i < 32_000 && town.level < 4; i++) tick(town);
  expect(town.level).toBe(4);
  const waters = realm(town);
  waters.next = 99_999;
  expect(order(town, 1, "settle")).toMatch(/Fonder/);
  const outbound = waters.ships.find((ship) => ship.mission === "colonize");
  while (waters.time <= Math.ceil(outbound.end / 10) * 10) advance(town);
  const miel = waters.lands[1];
  expect(miel.owner).toBe(0);
  // Controlled shortage; subsequent relief travels and resolves through the ordinary game.
  miel.town.food = 2;
  for (const resident of miel.town.people) {
    resident.wait = 9999;
    resident.hunger = 0;
  }
  advance(town);
  expect(miel.crisis).toBe(1);
  expect(town.food).toBeGreaterThan(20);
  expect(order(town, 1, "supply")).toMatch(/Ravitailler/);
  expect(waters.ships.find((ship) => ship.mission === "resupply")).toBeDefined();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.setViewportSize({ width: 540, height: 760 });
  await page.addInitScript((save) => {
    localStorage.setItem("little-god-v1", JSON.stringify(save));
  }, town);
  await page.goto("./");
  await page.locator("#resume").click();
  await page.locator("#archipel").click();
  await page.locator("#land-1").click();
  const islandPanel = page.locator("#info");
  const shortage = islandPanel.getByText(/^Pénurie · rétablissement/);
  await expect(shortage).toBeVisible();
  const closeup = islandPanel.getByRole("button", { name: "Vue rapprochée" });
  await closeup.focus();
  await expect(closeup).toBeFocused();
  await expect(shortage).toBeHidden({ timeout: 45_000 });
  await expect(islandPanel.getByText(/^Réserves locales ·/)).toContainText(/(1[6-9]|2[0-9]) vivres/);
  await expect(closeup).toBeFocused({ timeout: 500 });
  await page.keyboard.press("Enter");
  await expect(islandPanel.getByRole("button", { name: "‹ Carte de l’archipel" })).toBeFocused();
  expect(errors).toEqual([]);
});
