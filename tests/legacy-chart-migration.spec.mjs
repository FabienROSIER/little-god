import { test, expect } from "@playwright/test";
import { generate } from "../src/realm.ts";
import { prepareSylve } from "./fixtures/sylve.mjs";

test("Une ancienne partie gagnée quitte la grille sans recommencer", async ({
  browser,
  baseURL,
}) => {
  const town = prepareSylve(true);
  for (const land of town.realm.lands) {
    land.known = true;
    land.owner = 0;
  }
  town.realm.victories = ["Commerce", "Foi", "Divinité", "Territoire"];
  town.realm.rank = 4;
  const expected = generate(town.seed).lands.map(({ x, z }) => [x, z]);
  const page = await browser.newPage({
    viewport: { width: 320, height: 568 },
    hasTouch: true,
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  try {
    await page.addInitScript((snapshot) => {
      if (!localStorage.getItem("little-god-v1"))
        localStorage.setItem("little-god-v1", JSON.stringify(snapshot));
    }, town);
    await page.goto(baseURL);
    await page.locator("#resume").tap();
    await page.locator("#pause").tap();
    await page.locator("#archipel").tap();

    const pins = page.locator("#pins .islet");
    await expect(pins).toHaveCount(9);
    for (const width of [320, 844]) {
      await page.setViewportSize({ width, height: width === 320 ? 568 : 390 });
      await expect
        .poll(() =>
          pins.evaluateAll((nodes) => {
            const bands = nodes
              .map((n) => parseFloat(n.style.top))
              .sort((a, b) => a - b);
            return bands.filter((y, i) => i === 0 || y - bands[i - 1] > 9)
              .length;
          }),
        )
        .toBeGreaterThan(3);
      await page.screenshot({
        path: `captures/archipel-ancien-migre-${width}.png`,
      });
      await page.locator("#land-5").tap();
      await expect(page.locator("#info h2")).toHaveText(
        town.realm.lands[5].name,
      );
    }

    const read = () =>
      page.evaluate(() => JSON.parse(localStorage.getItem("little-god-v1")));
    const saved = await read();
    expect(saved.realm.lands.map(({ x, z }) => [x, z])).toEqual(expected);
    expect(
      saved.realm.lands.every((land) => land.known && land.owner === 0),
    ).toBe(true);
    expect(saved.realm.victories).toEqual(town.realm.victories);
    await page.reload();
    await page.locator("#resume").tap();
    await page.locator("#archipel").tap();
    await expect(pins).toHaveCount(9);
    expect((await read()).realm.lands.map(({ x, z }) => [x, z])).toEqual(
      expected,
    );
    expect(errors).toEqual([]);
  } finally {
    await page.close();
  }
});
