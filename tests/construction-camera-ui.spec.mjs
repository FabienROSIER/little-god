import { expect, test } from "@playwright/test";
import { create, tick } from "../src/sim.ts";

for (const [width, height] of [[320, 568], [568, 320]]) {
  test("Le vrai chantier se vise depuis l’objectif sans reprendre la partie, " + width, async ({
    browser, baseURL,
  }, info) => {
    const town = create(42);
    while (town.t <= 300 && !town.sites.some(q => q.kind === "Maison" && q.built > .05 && q.built < 1))
      tick(town);
    expect(town.t).toBeLessThan(301);
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: true, reducedMotion: "reduce" });
    try {
      await page.addInitScript(saved => localStorage.setItem("little-god-v1", JSON.stringify(saved)), town);
      await page.goto(baseURL);
      await page.getByRole("button", { name: "Continuer" }).tap({ timeout: 45000 });
      const pause = page.locator("#pause");
      await pause.tap();
      await expect(pause).toHaveAccessibleName("Reprendre");
      const state = () => page.evaluate(() => localStorage.getItem("little-god-v1"));
      const saved = await state();
      const village = page.locator("#village");
      const go = page.getByRole("button", { name: "Voir le chantier", exact: true });
      await village.tap();
      const article = page.locator("dialog[open] article");
      await expect(article).toContainText(/Maison en chantier/);
      await expect(article).toContainText(/Maisons achevées/);
      const checkTouch = async button => {
        await expect(button).toBeInViewport({ ratio: 1 });
        expect(await button.evaluate(el => {
          const box = el.getBoundingClientRect();
          for (const part of [.2, .5, .8]) {
            const pointer = document.elementFromPoint(box.x + box.width / 2, box.y + part * box.height);
            if (pointer !== el && !el.contains(pointer)) return false;
          }
          return box.height >= 40;
        })).toBe(true);
      };
      if (width > height) {
        await page.addStyleTag({ content: "dialog {font-family: 'DejaVu Sans',sans-serif;} dialog article {font-size:16px !important;}" });
      }
      await checkTouch(go);
      await checkTouch(page.getByRole("button", { name: "4e maison d’abord", exact: true }));
      await checkTouch(page.getByRole("button", { name: "Retour", exact: true }));
      expect(await article.evaluate(el => el.scrollTop)).toBe(0);
      await page.screenshot({ path: info.outputPath("fiche-chantier.png"), animations: "disabled" });
      await go.tap();
      await expect(article).toBeHidden();
      await expect(pause).toHaveAccessibleName("Reprendre");
      const recenter = page.getByRole("button", { name: "Recentrer", exact: true });
      await expect(recenter).toBeVisible();
      await recenter.tap();
      await expect(page.getByRole("button", { name: "Voir le village", exact: true })).toBeVisible();
      await expect(pause).toHaveAccessibleName("Reprendre");
      await village.tap();
      await expect(go).toBeVisible();
      await page.getByRole("button", { name: "Retour", exact: true }).tap();
      expect(await state()).toBe(saved);
    } finally { await page.close(); }
  });
}
