import { expect, test } from "@playwright/test";
import { create } from "../src/sim.ts";

const touchPoint = (button) =>
  button.evaluate((element) => {
    const { top, bottom, left, right } = element.getBoundingClientRect();
    const x = (left + right) / 2;
    const y = (top + bottom) / 2;
    return {
      x,
      y,
      hit: element.contains(document.elementFromPoint(x, y)),
    };
  });

for (const [view, width, height, resource, action] of [
  ["paysage", 667, 375, "Vivres", /Préparer le pouvoir Nourriture/],
  ["portrait étroit", 320, 568, "Bois", /Préparer la végétation/],
]) {
  test("Les fiches longues gardent un retour tactile en " + view, async ({
    browser,
    baseURL,
  }) => {
    const page = await browser.newPage({
      viewport: { width, height },
      hasTouch: true,
      isMobile: true,
    });
    try {
      const town = create(42);
      town.food = view === "paysage" ? 6 : 21;
      town.dry = view === "paysage" ? 220 : 0;
      town.event = 99999;
      await page.addInitScript(
        (saved) =>
          localStorage.setItem("little-god-v1", JSON.stringify(saved)),
        town,
      );
      await page.goto(baseURL);
      await page.getByRole("button", { name: "Continuer" }).tap();
      await page.locator("#pause").tap();
      await page
        .locator("#stats")
        .getByRole("button", { name: new RegExp("^" + resource + " :") })
        .tap();
      const panel = page.getByRole("dialog", { name: resource });
      await expect(panel).toBeVisible();

      const close = panel.getByRole("button", { name: "Retour" });
      await page.screenshot({
        path: "captures/fiche-mobile-" + width + ".png",
      });
      const entry = await touchPoint(close);
      expect(entry.hit, "Retour doit être touchable sans défilement").toBe(
        true,
      );
      const heading = panel.getByRole("heading", { name: resource });
      expect(
        (await touchPoint(heading)).hit,
        "Le titre de la fiche ne doit pas être coupé à l’ouverture",
      ).toBe(true);
      if (view === "paysage") {
        const rain = panel.getByRole("button", { name: /Préparer la pluie/ });
        expect(
          (await touchPoint(rain)).hit,
          "La réponse à la sécheresse doit rester touchable immédiatement",
        ).toBe(true);
      }

      const lastAction = panel.getByRole("button", { name: action });
      await lastAction.scrollIntoViewIfNeeded();
      expect(
        (await touchPoint(lastAction)).hit,
        "Le contenu de la fiche doit rester parcourable",
      ).toBe(true);
      const exit = await touchPoint(close);
      expect(exit.hit, "Le défilement ne doit pas masquer Retour").toBe(true);
      expect((await touchPoint(heading)).hit).toBe(true);
      await page.touchscreen.tap(exit.x, exit.y);
      await expect(panel).toBeHidden();
      await expect(page.locator("nav button[aria-pressed=true]")).toHaveCount(
        0,
      );
    } finally {
      await page.close();
    }
  });
}
