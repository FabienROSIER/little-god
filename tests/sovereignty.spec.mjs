import { expect, test } from "@playwright/test";

import { charterCampaign } from "./fixtures/sovereignty-campaign.mjs";

const state = charterCampaign();
for (const [width, height] of [
  [320, 568],
  [844, 390],
]) {
  test(
    "Ocre propose réellement garder ou devenir alliée au toucher, " + width,
    async ({ browser, baseURL }, ti) => {
      const page = await browser.newPage({
        viewport: { width, height },
        hasTouch: true,
        isMobile: true,
      });
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      const campaign = () =>
        page.evaluate(() => JSON.parse(localStorage.getItem("little-god-v1")));
      try {
        await page.addInitScript((saved) => {
          if (!localStorage.getItem("little-god-v1"))
            localStorage.setItem("little-god-v1", JSON.stringify(saved));
        }, state);
        await page.goto(baseURL);
        await page.locator("#resume").tap();
        await page.locator("#pause").tap();
        await page.locator("#archipel").tap();
        await page.locator("#land-1").tap();
        const defend = page.locator("#info [data-action=defend]");
        const charter = page.locator("#info [data-action=sovereignty]");
        await expect(defend).toBeEnabled();
        await expect(charter).toBeEnabled();
        const choice = page.getByRole("group", { name: "Après les renforts" });
        await expect(choice).toBeVisible();
        const fits = await choice.evaluate((group) => {
          const panel = group.closest("#info").getBoundingClientRect();
          return [...group.querySelectorAll("button")].every((button) => {
            const b = button.getBoundingClientRect();
            const top = document.elementFromPoint((b.left + b.right) / 2, (b.top + b.bottom) / 2);
            return b.top >= panel.top && b.bottom <= panel.bottom && !!top && button.contains(top);
          });
        });
        expect(fits).toBe(true);
        await page.screenshot({path:ti.outputPath("charte-deux-choix.png")});
        const before = await campaign();
        await charter.tap();
        const dialog = page.getByRole("dialog");
        await expect(dialog).toContainText(
          "Ses habitants et ses forts ne t’appartiendront plus",
        );
        await expect(dialog).toContainText("10 pierres");
        await expect(dialog).toContainText("12 vivres");
        await expect(dialog).toContainText(
          "sans remboursement si le raid est annulé",
        );
        expect((await campaign()).stone).toBe(before.stone);
        await page.screenshot({
          path: ti.outputPath("charte-confirmation.png"),
        });
        await dialog
          .getByRole("button", { name: "Engager les renforts", exact: true })
          .tap();
        await expect(page.locator("#info")).toContainText(
          "en attente du verdict",
        );
        const paid = await campaign();
        expect([paid.realm.lands[1].owner, paid.stone, paid.food]).toEqual([
          0,
          before.stone - 10,
          before.food - 12,
        ]);
        expect(
          paid.realm.ships.some((f) => f.to === 1 && f.sovereignty === 1),
        ).toBe(true);
        await page.locator("#seaSpeed").tap();
        await page.locator("#seaSpeed").tap();
        await page.locator("#seaPause").tap();
        await expect(page.locator("#info")).toContainText("Soléa · alliée", {
          timeout: 45000,
        });
        await page.locator("#seaPause").tap();
        const after = await campaign();
        expect(after.realm.lands[1].owner).toBe(1);
        expect(after.realm.pacts).toContain(1);
        expect(after.realm.victories).toContain("Foi");
        expect(errors).toEqual([]);
        await expect(page.locator("#info [data-action=unite]")).toBeDisabled();
        await expect(page.locator("#info [data-action=unite]")).toContainText(
          "Indépendance garantie",
        );
        await page.screenshot({ path: ti.outputPath("charte-alliee.png") });
      } finally {
        await page.close();
      }
    },
  );
}
