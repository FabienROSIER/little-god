import { expect, test } from "@playwright/test";
import { generate } from "../src/realm.ts";
import { create, populate } from "../src/sim.ts";

test("both real starting buildings can be compared and chosen on small touch screens", async ({
  browser,
  baseURL,
}, testInfo) => {
  for (const [width, height, id, label, biomeBuilding, destination, cargo] of [
    [320, 568, 1, /champ actif/i, "Champ", "Miel", "16 vivres et 3 or"],
    [568, 320, 2, /sanctuaire bâti/i, "Sanctuaire", "Opale", "25 ferveur et 3 or"],
  ]) {
    const town = create(2);
    populate(town, 18);
    Object.assign(town, { level: 4, wood: 118, stone: 62, food: 60 });
    town.realm = generate(2);
    town.realm.lands[2].known = id === 2;
    town.realm.lands[8].known = true; // Cendre: a bona fide available colony without the known specialty.
    const page = await browser.newPage({
      viewport: { width, height },
      hasTouch: true,
      isMobile: true,
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    const panel = page.locator("#info");
    try {
      await page.addInitScript(
        (saved) => localStorage.setItem("little-god-v1", JSON.stringify(saved)),
        town,
      );
      await page.goto(baseURL);
      await expect(page.locator("#resume")).toBeEnabled({ timeout: 45000 });
      await page.evaluate(() => {
        document.querySelector("#resume").click();
        document.querySelector("#pause").click();
      });
      await page.locator("#archipel").tap();
      // A different save with Opale hidden must never disclose its starting building.
      if (id === 1) {
        await page.locator("#land-2").tap();
        await expect(panel).toContainText("Terre inconnue");
        await expect(panel).not.toContainText(/à la fondation|sanctuaire|25 ferveur/i);
      }
      await page.locator("#land-3").tap();
      await expect(panel).toContainText("Falaises");
      await expect(panel).not.toContainText(/à la fondation/i);
      await page.locator("#land-8").tap();
      await expect(panel).toContainText("Cendre");
      await expect(panel.locator("[data-action=settle]")).toBeEnabled();
      await expect(panel).not.toContainText(/à la fondation/i);

      await page.locator("#land-" + id).tap();
      await expect(panel.getByRole("heading", { name: destination })).toBeVisible();
      const offeredCargo = panel.getByText("Sans route · Caisse possible : " + cargo);
      await expect(offeredCargo).toBeVisible();
      const founding = panel.getByText(/à la fondation/i);
      const shot = await page.screenshot({
        path: testInfo.outputPath("avant-depart-" + width + "x" + height + ".png"),
        animations: "disabled",
      });
      await testInfo.attach("avant le départ · " + width + "×" + height, {
        body: shot,
        contentType: "image/png",
      });
      await expect(founding).toHaveText(label, { timeout: 3500 });
      await expect(offeredCargo).not.toContainText(label);

      const settle = panel.getByRole("button", { name: /Fonder une colonie/ });
      await expect(settle).toBeEnabled();
      const hit = await settle.evaluate((b) => {
        const panel = b.closest("#info"), frame = panel.getBoundingClientRect();
        const note = Array.from(panel.querySelectorAll("b")).find((p) => /à la fondation/i.test(p.textContent));
        const text = note.getBoundingClientRect(), button = b.getBoundingClientRect();
        const x = button.left + button.width / 2, y = button.top + button.height / 2;
        return {
          x, y,
          geometry: { frame: frame.toJSON(), text: text.toJSON(),
            button: button.toJSON(), scroll: panel.scrollTop, center: document.elementFromPoint(x, y)?.outerHTML.slice(0, 170) },
          visible: panel.scrollTop === 0 &&
            frame.top <= text.top && text.bottom <= frame.bottom &&
            frame.top <= button.top && button.bottom <= frame.bottom &&
            b.contains(document.elementFromPoint(x, y)),
        };
      });
      expect(hit.visible, JSON.stringify(hit.geometry)).toBe(true);
      await page.touchscreen.tap(hit.x, hit.y);
      const dialog = page.getByRole("dialog", { name: destination });
      await expect(dialog).toContainText("Cinq habitants quitteront");
      await dialog.getByRole("button", { name: "Confirmer" }).tap();
      const state = () => page.evaluate(() => JSON.parse(localStorage.getItem("little-god-v1")));
      expect((await state()).people.length).toBe(town.people.length - 5);
      await page.locator("#seaSpeed").tap();
      await page.locator("#seaSpeed").tap();
      await page.locator("#seaPause").tap();
      await expect(panel).toContainText("Colonie · ", { timeout: 35000 });
      await page.locator("#seaPause").tap();
      await expect(panel).not.toContainText(/à la fondation/i);
      await page.locator("#isle").tap();
      const saved = (await state()).realm.lands[id];
      expect(saved.owner).toBe(0);
      expect(saved.town.sites.find((b) => b.kind === biomeBuilding)?.built).toBe(1);
      expect(errors).toEqual([]);
    } finally {
      await page.close();
    }
  }
});
