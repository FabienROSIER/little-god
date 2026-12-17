import { expect, test } from "@playwright/test";
import { create } from "../src/sim.ts";

async function openVillage(browser, baseURL, width, height) {
  const page = await browser.newPage({ viewport: { width, height } });
  try {
    const town = create(42);
    town.level = 3;
    town.event = 99999;
    await page.addInitScript(
      (saved) => localStorage.setItem("little-god-v1", JSON.stringify(saved)),
      town,
    );
    await page.goto(baseURL);
    await page.getByRole("button", { name: "Continuer" }).press("Space");
    await expect(page.locator("#main")).toBeVisible();
    return page;
  } catch (error) {
    await page.close();
    throw error;
  }
}

test("Espace ouvre Défis et Chroniques sans mettre le village en pause", async ({
  browser,
  baseURL,
}) => {
  const page = await openVillage(browser, baseURL, 320, 568);
  try {
    const pause = page.locator("#pause");
    await expect(pause).toHaveAccessibleName("Pause");
    await page.locator("#trials").press("Space");
    await expect(
      page.getByRole("heading", { name: "Les épreuves divines" }),
    ).toBeVisible({ timeout: 5000 });
    await page.getByRole("button", { name: "Retour à l’île" }).press("Space");
    await expect(pause).toHaveAccessibleName("Pause");

    await page.locator("#journal").press("Space");
    const journal = page.getByRole("dialog", { name: "Chroniques" });
    await expect(journal).toBeVisible();
    await journal.getByRole("button", { name: "Retour" }).press("Space");
    await expect(journal).toBeHidden();
    await expect(pause).toHaveAccessibleName("Pause");
  } finally {
    await page.close();
  }
});

test("En paysage, Espace active la commande cliquée puis redevient Pause sur la toile", async ({
  browser,
  baseURL,
}) => {
  const page = await openVillage(browser, baseURL, 667, 375);
  try {
    const home = page.locator("#home");
    const pause = page.locator("#pause");
    const before = await home.getAttribute("aria-label");
    await home.click();
    await expect(home).toBeFocused();
    await expect(home).not.toHaveAccessibleName(before);

    await page.keyboard.press("Space");
    await expect(home).toHaveAccessibleName(before, { timeout: 5000 });
    await expect(pause).toHaveAccessibleName("Pause");

    await page.mouse.click(333, 188);
    await expect(home).not.toBeFocused();
    await page.keyboard.press("Space");
    await expect(pause).toHaveAccessibleName("Reprendre");
    await page.keyboard.press("Space");
    await expect(pause).toHaveAccessibleName("Pause");
  } finally {
    await page.close();
  }
});

test("L’Archipel garde Pause hors commande et Espace sur Retour au village", async ({
  browser,
  baseURL,
}) => {
  const page = await openVillage(browser, baseURL, 667, 375);
  try {
    await page.locator("#archipel").press("Enter");
    const atlas = page.locator("#atlas");
    const seaPause = page.locator("#seaPause");
    await expect(atlas).toBeVisible();
    await expect(seaPause).toHaveAccessibleName("Pause de l’archipel");
    expect(await page.evaluate(() => document.activeElement?.tagName)).not.toBe(
      "BUTTON",
    );

    await page.keyboard.press("Space");
    await expect(seaPause).toHaveAccessibleName("Reprendre");
    await page.keyboard.press("Space");
    await expect(seaPause).toHaveAccessibleName("Pause");

    await page.locator("#isle").press("Space");
    await expect(atlas).toBeHidden({ timeout: 5000 });
    await expect(page.locator("#main")).toBeVisible();
    await expect(page.locator("#pause")).toHaveAccessibleName("Pause");
  } finally {
    await page.close();
  }
});
