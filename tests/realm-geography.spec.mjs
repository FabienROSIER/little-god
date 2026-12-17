import { test, expect } from "@playwright/test";
import { create, tick } from "../src/sim.ts";
import { realm } from "../src/realm.ts";
const city = create(42);
for (let i = 0; i < 32000 && city.people.length < 60; i++) tick(city);

test("La nouvelle carte se lit et se touche en portrait et paysage", async ({
  browser,
  baseURL,
}) => {
  const page = await browser.newPage({
    viewport: { width: 320, height: 568 },
    hasTouch: true,
  });
  try {
    await page.addInitScript(
      (saved) => localStorage.setItem("little-god-v1", JSON.stringify(saved)),
      city,
    );
    await page.goto(baseURL);
    await page.locator("#resume").tap();
    await page.locator("#archipel").tap();
    await expect(page.locator("#pins .islet")).toHaveCount(9);
    await page.locator("#seaPause").tap();
    for (const viewport of [
      { width: 320, height: 568 },
      { width: 844, height: 390 },
    ]) {
      await page.setViewportSize(viewport);
      await expect
        .poll(async () =>
          page.locator("#pins .islet").evaluateAll((nodes) =>
            nodes.every((node) => {
              const { left, right, top, bottom } = node.getBoundingClientRect();
              const water = document
                .querySelector("#waters")
                .getBoundingClientRect();
              const x = (left + right) / 2,
                y = (top + bottom) / 2;
              return (
                x >= water.left &&
                y >= water.top &&
                x <= water.right &&
                y <= water.bottom &&
                document.elementFromPoint(x, y)?.closest(".islet") === node
              );
            }),
          ),
        )
        .toBe(true);
      await page.screenshot({
        path: `captures/archipel-chenaux-${viewport.width}.png`,
      });
      await page.locator("#land-1").tap();
      await expect(page.locator("#info h2")).toHaveText(
        realm(structuredClone(city)).lands[1].name,
      );
      await page.locator("#land-0").tap();
    }
  } finally {
    await page.close();
  }
});
