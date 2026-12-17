import { test, expect } from "@playwright/test";
import { prepareSylve } from "./fixtures/sylve.mjs";

test("L’offensive ralentit depuis ×4 pour rendre le renfort allié lisible au toucher", async ({
  browser,
  baseURL,
}) => {
  const town = prepareSylve();
  const page = await browser.newPage({
    viewport: { width: 320, height: 640 },
    hasTouch: true,
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  try {
    await page.addInitScript(
      (state) => localStorage.setItem("little-god-v1", JSON.stringify(state)),
      town,
    );
    await page.goto(baseURL);
    await page.getByRole("button", { name: "Continuer" }).tap();
    await page.locator("#pause").tap();
    await page.locator("#archipel").tap();
    await page.locator("#seaSpeed").tap();
    await page.locator("#seaSpeed").tap();
    await expect(page.locator("#seaSpeed")).toHaveText("×4");
    await page.locator("#land-5").tap();
    await page.locator("[data-action=attack]").tap();
    await page.getByRole("button", { name: "Confirmer", exact: true }).tap();
    await expect(page.locator("#seaSpeed")).toHaveText("×1");

    const panel = page.locator("#info");
    await expect(
      panel.getByRole("heading", { name: "Appui naval" }),
    ).toBeVisible();
    const ally = panel.locator("[data-action=reinforce-3]");
    const colony = panel.locator("[data-action=reinforce-1]");
    for (const action of [colony, ally]) {
      await expect(action).toBeEnabled();
      expect(
        await action.evaluate((el) => {
          const info = el.closest("#info");
          const clip = info.getBoundingClientRect();
          const rect = el.getBoundingClientRect();
          const hit = document.elementFromPoint(
            rect.left + rect.width / 2,
            rect.top + rect.height / 2,
          );
          return (
            info.scrollTop === 0 &&
            rect.top >= clip.top &&
            rect.bottom <= clip.bottom &&
            el.contains(hit)
          );
        }),
        "L’action doit être visible et touchable sans faire défiler la fiche",
      ).toBe(true);
    }
    await expect(colony).toContainText("Opale");
    await expect(colony).toContainText("16 s");
    await expect(ally).toContainText("Cendre");
    await expect(ally).toContainText("3 habitants · 6 vivres locaux · 9 s");
    await expect(ally).toContainText("défense −2");
    await page.screenshot({
      path: "captures/appui-naval-choix.png",
      animations: "disabled",
    });
    await ally.tap();
    await expect(
      panel.locator(".voyage").filter({ hasText: "Renfort de Cendre" }),
    ).toContainText("9 s");
    const save = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("little-god-v1")),
    );
    const escort = save.realm.ships.find((ship) => ship.mission === "support");
    expect(escort.from).toBe(3);
    expect(escort.to).toBe(5);
    expect(escort.god).toBe(1);
    expect(escort.detachment.crew).toHaveLength(3);
    expect(save.realm.lands[3].pop).toBe(town.realm.lands[3].pop - 3);
    await page.screenshot({
      path: "captures/appui-naval-en-mer.png",
      animations: "disabled",
    });
    expect(errors).toEqual([]);
  } finally {
    await page.close();
  }
});
