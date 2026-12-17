import { test, expect } from "@playwright/test";
import { create } from "../src/sim.ts";

async function openTown(browser, baseURL, width, height, edit = () => {}) {
  const page = await browser.newPage({
    viewport: { width, height },
    hasTouch: true,
  });
  const town = create(42);
  town.event = 99999;
  edit(town);
  await page.addInitScript(
    (state) => localStorage.setItem("little-god-v1", JSON.stringify(state)),
    town,
  );
  await page.goto(baseURL);
  await page.getByRole("button", { name: "Continuer" }).tap();
  await page.locator("#pause").tap();
  return page;
}

for (const [view, width, height] of [
  ["portrait", 320, 740],
  ["paysage", 667, 375],
]) {
  test(
    "Les cinq ressources sont nommées et consultables en " + view,
    async ({ browser, baseURL }) => {
      const page = await openTown(browser, baseURL, width, height, (town) => {
        town.glory = 14;
      });
      const stats = page.locator("#stats");
      for (const name of ["Habitants", "Vivres", "Bois", "Pierre", "Ferveur"]) {
        const tile = stats.getByRole("button", {
          name: new RegExp("^" + name + " :"),
        });
        await expect(tile).toBeVisible({ timeout: 5000 });
        await expect(tile.getByText(name, { exact: true })).toBeVisible();
        const bounds = await tile.boundingBox();
        expect(bounds.width).toBeGreaterThanOrEqual(44);
        expect(bounds.height).toBeGreaterThanOrEqual(44);
        expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
      }
      const bar = await stats.boundingBox();
      const journal = await page.locator("#journal").boundingBox();
      expect(bar.y + bar.height).toBeLessThanOrEqual(journal.y);
      await page.screenshot({ path: "captures/ressources-" + view + ".png" });
      await stats.getByRole("button", { name: /^Ferveur :/ }).tap();
      const panel = page.getByRole("dialog");
      await expect(panel).toContainText(/14 \/ 15.*Bénédiction/);
      await expect(panel).toContainText(/25 énergie/);
      await expect(panel).toContainText(/prière/);
      await page.close();
    },
  );
}

test("Demander la pierre garde le bois intact et s’annule", async ({
  browser,
  baseURL,
}) => {
  const page = await openTown(browser, baseURL, 360, 800);
  const stats = page.locator("#stats");
  const stone = stats.getByRole("button", { name: /^Pierre :/ });
  await expect(stone).toBeVisible({ timeout: 5000 });
  await stone.tap();
  const panel = page.getByRole("dialog");
  await expect(panel).toContainText(/Bois 4 \/ 9.*Pierre 2 \/ 4/);
  await panel.getByRole("button", { name: "Prioriser la pierre" }).tap();
  await expect(stone).toHaveAttribute("data-priority", "active");
  await expect(stone).toHaveAccessibleName(/Pierre : 2/);
  await expect(
    stats.getByRole("button", { name: /^Bois :/ }),
  ).toHaveAccessibleName(/Bois : 4/);
  await stone.tap();
  await panel.getByRole("button", { name: "Annuler la priorité" }).tap();
  await expect(stone).not.toHaveAttribute("data-priority", "active");
  await page.close();
});

test("Un chantier déjà lancé n’est pas signalé comme bloqué par ses matériaux", async ({
  browser,
  baseURL,
}) => {
  const page = await openTown(browser, baseURL, 360, 800, (town) => {
    const home = town.sites.find((site) => site.kind === "Maison");
    home.built = 0.4;
    town.wood = 1;
    town.stone = 0;
  });
  const tile = page.locator("#stats").getByRole("button", { name: /^Bois :/ });
  await expect(tile).toBeVisible({ timeout: 5000 });
  await tile.tap();
  const panel = page.getByRole("dialog");
  await expect(panel).toContainText(/Maison en chantier/);
  await expect(panel).toContainText(/chantier suivant/);
  await expect(panel).not.toContainText(/chantier bloqué/);
  await page.close();
});

test("Les raccourcis indiquent l’énergie manquante sans fermer la fiche", async ({
  browser,
  baseURL,
}) => {
  const page = await openTown(browser, baseURL, 320, 740, (town) => {
    town.energy = 3;
    town.food = 2;
    town.dry = 800;
  });
  const tile = page
    .locator("#stats")
    .getByRole("button", { name: /^Vivres :/ });
  await tile.tap();
  const panel = page.getByRole("dialog");
  await expect(
    panel.getByRole("button", { name: /Nourriture.*18 énergie requise/ }),
  ).toBeDisabled({ timeout: 5000 });
  await expect(
    panel.getByRole("button", { name: /Pluie.*12 énergie requise/ }),
  ).toBeDisabled();
  await expect(panel).toBeVisible();
  await page.close();
});

test("La priorité en attente explique pourquoi les vivres passent d’abord", async ({
  browser,
  baseURL,
}) => {
  const page = await openTown(browser, baseURL, 320, 740, (town) => {
    town.wood = 9;
    town.stone = 2;
    town.food = 21;
  });
  const tile = page
    .locator("#stats")
    .getByRole("button", { name: /^Pierre :/ });
  await tile.tap();
  const panel = page.getByRole("dialog");
  await expect(panel).toContainText(/21 \/ 32 vivres/, { timeout: 5000 });
  await panel.getByRole("button", { name: "Prioriser la pierre" }).tap();
  await expect(tile).toHaveAttribute("data-priority", "waiting");
  await expect(tile).toHaveAccessibleName(/en attente/);
  await page.close();
});
