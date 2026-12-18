import { test, expect } from "@playwright/test";
import { create } from "../src/sim.ts";
import { realm } from "../src/realm.ts";

test("Une offrande charge un bateau, puis une seule caisse arrive sur mobile après reprise", async ({
  browser,
  baseURL,
}) => {
  const town = create(35);
  Object.assign(town, {
    level: 3,
    wood: 4,
    stone: 2,
    food: 53,
    event: 99999,
    birth: 99999,
  });
  town.people.forEach((p) => (p.wait = 9999));
  realm(town).next = 99999;
  const page = await browser.newPage({
    viewport: { width: 320, height: 640 },
    hasTouch: true,
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  const saved = () =>
    page.evaluate(() => JSON.parse(localStorage.getItem("little-god-v1")));
  const openPaused = async () => {
    await page.locator("#resume").tap();
    await page.locator("#pause").tap();
    await page.locator("#archipel").tap();
  };
  try {
    await page.addInitScript((s) => {
      if (!localStorage.getItem("little-god-v1"))
        localStorage.setItem("little-god-v1", JSON.stringify(s));
    }, town);
    await page.goto(baseURL);
    await openPaused();
    await page.locator("#land-3").tap();
    const quote = page.locator("[data-action=aid-welcome]");
    await expect(page.locator("#info")).toContainText(/Route possible après alliance \(village 5\) :/);
    await expect(page.locator("#info")).toContainText("ton influence retombe à 15 %");
    await expect(quote).toContainText(
      /14 vivres · 5 or.*\+4 bois, \+2 pierres dans \d+ s/,
    );
    let s = await saved();
    expect([
      s.food,
      s.realm.gold,
      s.wood,
      s.stone,
      s.realm.ships.length,
    ]).toEqual([53, 40, 4, 2, 0]);
    await quote.tap();
    await expect(page.locator("[data-welcome-transit]")).toContainText(
      /\+4 bois, \+2 pierres · \d+ s/,
    );
    await expect(page.locator("#land-0")).toHaveAccessibleName(
      /Caisse de bienvenue.*\d+ s/,
    );
    s = await saved();
    expect([s.food, s.realm.gold, s.wood, s.stone]).toEqual([39, 35, 4, 2]);
    const [ship] = s.realm.ships;
    expect(ship.welcomeCargo).toBe(true);
    await page.screenshot({ path: "captures/caisse-bienvenue-en-mer.png" });
    await page.reload();
    await openPaused();
    await expect(page.locator("#info")).toContainText("Caisse de ");
    expect((await saved()).realm.ships.filter((f) => f.welcomeCargo)).toEqual([
      ship,
    ]);
    await page.locator("#seaSpeed").tap();
    await page.locator("#seaSpeed").tap();
    await page.locator("#isle").tap();
    await page.locator("#pause").tap();
    await expect(page.locator("#hint")).toContainText(
      "Caisse de bienvenue reçue au port · +4 bois, +2 pierres",
      { timeout: 30000 },
    );
    await page.locator("#pause").tap();
    await page.locator("#journal").tap();
    await expect(page.locator("dialog")).toContainText(
      "Caisse de bienvenue reçue au port · +4 bois, +2 pierres",
    );
    await page.getByRole("button", { name: "Retour", exact: true }).tap();
    await page.locator("#archipel").tap();
    await page.locator("#land-3").tap();
    await expect(quote).toHaveCount(0);
    await expect(page.locator("[data-action=aid]")).toBeEnabled();
    s = await saved();
    expect([s.wood, s.stone, s.realm.welcomeCrate]).toEqual([
      8,
      4,
      "delivered",
    ]);
    expect(errors).toEqual([]);
  } finally {
    await page.close();
  }
});
