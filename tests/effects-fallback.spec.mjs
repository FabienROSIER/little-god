import { expect, test } from "@playwright/test";
import { create } from "../src/sim.ts";

test("Le village et les pouvoirs restent jouables si le chargement des débris échoue", async ({
  browser,
  baseURL,
}) => {
  const page = await browser.newPage({
    viewport: { width: 844, height: 390 },
    hasTouch: true,
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  try {
    await page.route(/rapier-.*\.js(?:\?|$)/, (request) => request.abort());
    const village = create(42);
    village.glory = 100;
    village.t = 2200;
    village.event = 3000;
    await page.addInitScript(
      (save) => localStorage.setItem("little-god-v1", JSON.stringify(save)),
      village,
    );
    await page.goto(baseURL);
    await page.getByRole("button", { name: "Continuer" }).tap();
    await expect(page.locator("nav")).toBeVisible();
    await page.getByRole("button", { name: "Météorite", exact: true }).tap();
    await page.touchscreen.tap(422, 172);
    await expect(page.locator("nav .active")).toHaveCount(0);
    await page.locator("#journal").tap();
    await expect(page.locator("article")).toContainText("Météorite");
    await expect(page.locator("body")).toHaveAttribute(
      "data-physics",
      "fallback",
      { timeout: 5000 },
    );
    expect(errors).toEqual([]);
  } finally {
    await page.close();
  }
});
