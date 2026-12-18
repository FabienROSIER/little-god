import { test, expect } from "@playwright/test";
import { order, orders } from "../src/realm.ts";
import { lastKnownPortCampaign } from "./fixtures/last-port.mjs";

function campaign(alliedWithUmbra) {
  const town = lastKnownPortCampaign();
  const target = town.realm.lands.find((land) => land.name === "Falaises");
  const other = town.realm.lands.find((land) => land.name === "Sylve");
  const act = (id, key) => {
    expect(orders(town, id).find((o) => o.id === key)?.reason).toBe("");
    return order(town, id, key);
  };
  while (target.faith < 80) act(target.id, "aid");
  while (other.faith < 55) act(other.id, "aid");
  if (alliedWithUmbra) act(other.id, "pact");
  act(target.id, "attack");
  return { town, target, other };
}

test("une alliance avertit avant d’annuler l’offensive, sans bloquer un autre pacte", async ({
  browser,
  baseURL,
}, testInfo) => {
  for (const [alliedWithUmbra, width, height] of [
    [true, 320, 568],
    [false, 667, 375],
  ]) {
    const { town, target, other } = campaign(alliedWithUmbra);
    const page = await browser.newPage({
      viewport: { width, height },
      hasTouch: true,
      isMobile: true,
    });
    const read = () =>
      page.evaluate(() => JSON.parse(localStorage.getItem("little-god-v1")));
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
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
      const island = alliedWithUmbra ? target : other;
      await page.locator("#land-" + island.id).tap();
      const pact = page.locator("#info [data-action=pact]");
      await expect(pact).toBeEnabled();
      const before = await read();
      const assault = (state) =>
        state.realm.ships.find((f) => f.mission === "attack" && f.god === 0);
      expect(assault(before)?.to).toBe(target.id);
      await pact.tap();
      const modal = page.getByRole("dialog");
      if (alliedWithUmbra) {
        await expect(modal).toContainText(/offensive sur Falaises/i);
        await expect(modal).toContainText(/sans remboursement/);
        expect(await read()).toEqual(before);
        await page.screenshot({
          path: testInfo.outputPath("pacte-en-mer-320.png"),
        });
        await modal.getByRole("button", { name: "Retour" }).tap();
        expect(await read()).toEqual(before);
        await pact.tap();
        await modal.getByRole("button", { name: "Confirmer" }).tap();
        const after = await read();
        expect(assault(after)).toBeUndefined();
        expect(after.realm.victories).toContain("Diplomatie");
        expect(after.realm.gold).toBe(before.realm.gold - 15);
        expect(after.wood).toBe(before.wood);
        expect(after.food).toBe(before.food);
      } else {
        await expect(modal).toHaveCount(0);
        const after = await read();
        expect(assault(after)).toEqual(assault(before));
        expect(after.realm.gold).toBe(before.realm.gold - 15);
        expect(after.realm.pacts).toContain(other.owner);
      }
      expect(errors).toEqual([]);
    } finally {
      await page.close();
    }
  }
});
