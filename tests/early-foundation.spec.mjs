import { expect, test } from "@playwright/test";
import { earlyFoundationCampaign } from "./fixtures/early-foundation-campaign.mjs";

for (const [width, height, seed, plan] of [
  [320, 568, 42, "field"],
  [844, 390, 17, "harbor"],
]) {
  test(
    "Au niveau 3 le départ annonce le vrai choix et ne prend personne avant confirmation · " +
      width,
    async ({ browser, baseURL }, ti) => {
      const { town, island } = earlyFoundationCampaign(seed, plan);
      const page = await browser.newPage({
        viewport: { width, height },
        hasTouch: true,
        isMobile: true,
      });
      const save = () =>
        page.evaluate(() => JSON.parse(localStorage.getItem("little-god-v1")));
      try {
        await page.addInitScript((saved) => {
          if (!localStorage.getItem("little-god-v1"))
            localStorage.setItem("little-god-v1", JSON.stringify(saved));
        }, town);
        await page.goto(baseURL);
        await page.locator("#resume").tap();
        await page.locator("#pause").tap();
        await page.locator("#archipel").tap();
        await page.locator("#report").tap();
        const panel = page.locator("#info");
        await expect(panel).toContainText(
          "niveau 4 pour ouvrir les routes commerciales",
        );
        await page.locator("#land-" + island).tap();
        const button = panel.locator("[data-action=settle]");
        await expect(button).toBeEnabled();
        await expect(button).toContainText("5 habitants partent");
        const snap = await save();
        await button.tap();
        const dialog = page.getByRole("dialog");
        await expect(dialog).toContainText(
          "Garder les cinq habitants accélère la croissance de la capitale",
        );
        await expect(dialog).toContainText(
          "Les routes commerciales s’ouvrent au niveau 4",
        );
        await expect(dialog).toContainText("18 bois · 24 vivres · 6 pierres");
        await page.screenshot({ path: ti.outputPath("fondation-choix.png") });
        await page.keyboard.press("Escape");
        await expect(dialog).toBeHidden();
        let saved = await save();
        expect(saved.people.length).toBe(snap.people.length);
        expect(
          saved.realm.ships.some(
            (f) => f.god === 0 && f.mission === "colonize",
          ),
        ).toBe(false);
        await button.tap();
        await dialog
          .getByRole("button", { name: "Confirmer", exact: true })
          .tap();
        saved = await save();
        const ship = saved.realm.ships.find(
          (f) => f.god === 0 && f.mission === "colonize",
        );
        expect(saved.level).toBe(3);
        expect(ship.to).toBe(island);
        expect(ship.founders.map((p) => p.name)).toEqual(
          snap.people.slice(-5).map((p) => p.name),
        );
        expect(saved.people.length).toBe(snap.people.length - 5);
        expect(saved.turningPoint?.snapshot.level).toBe(3);
        await page.locator("#seaSpeed").tap();
        await page.locator("#seaSpeed").tap();
        await page.locator("#seaPause").tap();
        await page.waitForFunction(
          (id) =>
            JSON.parse(localStorage.getItem("little-god-v1")).realm.lands[id]
              .owner === 0,
          island,
          { timeout: 35000 },
        );
        await page.locator("#seaPause").tap();
        const arrived = await save();
        const landed = arrived.realm.lands[island];
        // Periodic saves can include real births since the first landing.
        expect(landed.town.people.map((p) => p.name)).toEqual(
          expect.arrayContaining(ship.founders.map((p) => p.name)),
        );
        expect(landed.pop).toBe(landed.town.people.length);
        expect(arrived.level).toBe(3);
        await expect(panel.locator("[data-action=route]")).toBeDisabled();
        await page.screenshot({ path: ti.outputPath("fondation-colonie.png") });
      } finally {
        await page.close();
      }
    },
  );
}
