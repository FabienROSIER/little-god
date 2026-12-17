import { test, expect } from "@playwright/test";
import { create } from "../src/sim.ts";

test("La fiche d’une maison ne masque pas les Chroniques sur un mobile étroit", async ({
  browser,
  baseURL,
}) => {
  const page = await browser.newPage({
    viewport: { width: 320, height: 740 },
    hasTouch: true,
  });
  try {
    const town = create(42);
    town.event = 99999;
    town.dry = 700;
    for (const person of town.people) person.wait = 9999;
    // Place a house near screen center with the default camera.
    Object.assign(town.sites[0], { x: 0, z: 1.75 });
    await page.addInitScript(
      (state) => localStorage.setItem("little-god-v1", JSON.stringify(state)),
      town,
    );
    await page.goto(baseURL);
    await page.getByRole("button", { name: "Continuer" }).tap();
    await page.touchscreen.tap(159, 337);
    await expect(page.locator("aside")).toContainText("Maison");
    await expect(page.locator("aside")).toBeVisible();

    const bounds = await page.locator("#journal").boundingBox();
    await page.touchscreen.tap(
      Math.round(bounds.x + bounds.width / 2),
      Math.round(bounds.y + bounds.height - 2),
    );
    await expect(
      page.getByRole("dialog", { name: "Chroniques" }),
    ).toBeVisible();
  } finally {
    await page.close();
  }
});
