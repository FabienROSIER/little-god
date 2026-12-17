import { test, expect } from "@playwright/test";
import { create, request } from "../src/sim.ts";

test("Une prière plantée attend une livraison sans suggérer un deuxième lancer", async ({
  browser,
  baseURL,
}) => {
  const town = create(42);
  town.wood = 4;
  town.event = 99999;
  town.woodPrayer = { until: town.t + 450, trees: [] };
  for (const person of town.people) person.wait = 9999;
  expect(request(town)?.pending).toBe(true);
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
  });
  try {
    await page.addInitScript(
      (state) => localStorage.setItem("little-god-v1", JSON.stringify(state)),
      town,
    );
    await page.goto(baseURL);
    await page.getByRole("button", { name: "Continuer" }).tap();
    const journal = page.locator("#journal");
    await expect(journal).toContainText("livraison attendue");
    await journal.tap();
    const dialog = page.getByRole("dialog", { name: "Chroniques" });
    await expect(dialog).toContainText("premier dépôt de bois");
    await expect(
      dialog.getByRole("button", { name: /Choisir.*Végétation/ }),
    ).toHaveCount(0);
    await dialog.getByRole("button", { name: "Retour" }).tap();

    const growth = page.locator('nav button[aria-label="Végétation"]');
    await expect(growth).not.toHaveClass(/wanted/);
    await growth.tap();
    await expect(growth).toHaveAttribute("aria-pressed", "true");
  } finally {
    await page.close();
  }
});
