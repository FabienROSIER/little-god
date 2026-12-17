import { test, expect } from "@playwright/test";
import { create } from "../src/sim.ts";

const mobile = {
  viewport: { width: 320, height: 568 },
  hasTouch: true,
  isMobile: true,
};
const missingTwo = /Il manque 2 pierres/;

async function tapVisible(page, button) {
  await expect(button).toBeInViewport({ ratio: 1 });
  const box = await button.boundingBox();
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
}

test("La première maison indique la pierre manquante après le bois livré, puis reprend la construction", async ({
  browser,
  baseURL,
}, testInfo) => {
  const page = await browser.newPage(mobile);
  try {
    // Stable map, but the save, workers, deliveries and construction are all created by the running game.
    await page.addInitScript(() => {
      const random = crypto.getRandomValues.bind(crypto);
      crypto.getRandomValues = (out) => {
        if (out instanceof Uint32Array && out.length === 1) {
          out[0] = 42;
          return out;
        }
        return random(out);
      };
    });
    await page.goto(baseURL);
    expect(
      await page.evaluate(() => localStorage.getItem("little-god-v1")),
    ).toBeNull();
    const newGame = page.getByRole("button", { name: "Nouvelle partie" });
    await expect(newGame).toBeEnabled({ timeout: 45000 });
    await tapVisible(page, newGame);
    const hint = page.locator("#hint");
    const journal = page.locator("#journal");
    await expect(journal).toContainText(/arbres|bois/i);
    await expect(hint).not.toContainText(/pierres/);
    await expect(journal).toHaveText("Chroniques", { timeout: 50000 });
    await expect(hint).toContainText(missingTwo, { timeout: 3000 });
    await tapVisible(page, hint);
    const stone = page.getByRole("dialog", { name: "Pierre", exact: true });
    await expect(stone).toBeVisible();
    await expect(stone).toContainText("Pierre 2 / 4");
    await expect(
      stone.getByRole("button", { name: "Prioriser la pierre" }),
    ).toBeVisible();
    await page.screenshot({
      path: testInfo.outputPath("fiche-pierre-320x568.png"),
    });
    await tapVisible(page, stone.getByRole("button", { name: "Retour" }));
    await expect(stone).toBeHidden();
    await expect(hint).toBeFocused();
    await tapVisible(page, page.locator("#pause"));
    await tapVisible(page, page.getByRole("button", { name: "Paramètres" }));
    await Promise.all([
      page.waitForEvent("domcontentloaded"),
      page.getByRole("button", { name: "Sauvegarder et quitter" }).tap(),
    ]);
    const before = await page.evaluate(() => {
      const saved = JSON.parse(localStorage.getItem("little-god-v1"));
      return {
        t: saved.t,
        wood: saved.wood,
        stone: saved.stone,
        casts: saved.casts,
      };
    });
    expect(before.t).toBeGreaterThan(0);
    expect(before.wood).toBeGreaterThanOrEqual(9);
    expect(before.stone).toBe(2);
    expect(before.casts).toBe(0);
    const resume = page.getByRole("button", { name: "Continuer" });
    await expect(resume).toBeEnabled({ timeout: 45000 });
    await tapVisible(page, resume);
    await expect(hint).toContainText(missingTwo);
    await page.screenshot({
      path: testInfo.outputPath("reprise-pierre-320x568.png"),
    });
    await expect(journal).toHaveText("Chroniques");
    await tapVisible(page, journal);
    const chronicles = page.getByRole("dialog", { name: "Chroniques" });
    await expect(chronicles).toBeVisible();
    await tapVisible(page, chronicles.getByRole("button", { name: "Retour" }));
    const build = page.locator("#village");
    await expect(build).toHaveAttribute("data-construction", "", {
      timeout: 50000,
    });
    await expect(hint).not.toContainText(missingTwo);
    await expect(build).toHaveAccessibleName(/Maison en chantier/);
    await page.screenshot({
      path: testInfo.outputPath("maison-en-chantier-320x568.png"),
    });
    console.info(
      `Reprise réelle : bois ${before.wood}, pierre ${before.stone}, aucun sort, puis Maison en chantier.`,
    );
  } finally {
    await page.close();
  }
});

test("Une notification de Foudre et la sélection d’un pouvoir restent prioritaires sur l’aide Pierre", async ({
  browser,
  baseURL,
}) => {
  const town = create(42);
  town.wood = 10;
  town.stone = 3;
  town.event = 99999;
  for (const person of town.people) person.wait = 9999;
  const page = await browser.newPage(mobile);
  try {
    await page.addInitScript(
      (state) => localStorage.setItem("little-god-v1", JSON.stringify(state)),
      town,
    );
    await page.goto(baseURL);
    const resume = page.getByRole("button", { name: "Continuer" });
    await expect(resume).toBeEnabled({ timeout: 45000 });
    await tapVisible(page, resume);
    const hint = page.locator("#hint");
    await expect(hint).toContainText(/Il manque 1 pierre\b/);
    await tapVisible(page, page.locator('nav button[aria-label="Foudre"]'));
    await expect(hint).toContainText(/Foudre.*ferveur requise/);
    await tapVisible(page, page.locator('nav button[aria-label="Pluie"]'));
    await expect(hint).toContainText(/Pluie/);
    await tapVisible(page, hint);
    await expect(hint).toContainText(/Il manque 1 pierre\b/);
  } finally {
    await page.close();
  }
});
