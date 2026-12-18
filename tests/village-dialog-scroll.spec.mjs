import { test, expect } from "@playwright/test";
import { create } from "../src/sim.ts";

test("Le Village et les ressources rouvrent sur le début du texte en paysage", async ({
  browser,
  baseURL,
}) => {
  const town = create(42);
  town.level = 2;
  town.event = town.birth = 99999;
  town.food = 36;
  town.glory = 17;
  town.wood = 1;
  town.stone = 0;
  town.people[0].job = "Construit";
  town.sites.push(
    { x: -4.9, z: -1.3, kind: "Maison", stock: 10, fire: 0, built: 1, tier: 1 },
    { x: 4.9, z: 3.8, kind: "Champ", stock: 10, fire: 0, built: 0.05, tier: 1 },
  );
  const page = await browser.newPage({
    viewport: { width: 568, height: 320 },
    hasTouch: true,
    isMobile: true,
  });
  try {
    await page.addInitScript(
      (state) => localStorage.setItem("little-god-v1", JSON.stringify(state)),
      town,
    );
    await page.goto(baseURL);
    await expect(page.locator("#resume")).toBeEnabled({ timeout: 45000 });
    await page.evaluate(() => {
      document.querySelector("#resume").click();
      document.querySelector("#pause").click();
    });
    const village = page.locator("#village");
    const article = page.locator("dialog[open] article");
    const close = page.getByRole("button", { name: "Retour" });
    const scroll = () => article.evaluate((el) => el.scrollTop);
    const toBottom = () =>
      article.evaluate((el) => (el.scrollTop = el.scrollHeight));
    await village.press("Enter");
    const villageDialog = page.getByRole("dialog", { name: "Hameau" });
    const heading = villageDialog.getByRole("heading", { name: "Hameau" });
    await expect(heading).toBeFocused();
    await expect(article).toContainText(/Champ en chantier/);
    await expect(article).toContainText("Auréa · Jour 1");
    await expect(article).not.toContainText("Île 42");
    expect(
      await page.evaluate(
        () => JSON.parse(localStorage.getItem("little-god-v1")).realm,
      ),
    ).toBeUndefined();
    await toBottom();
    expect(await scroll()).toBeGreaterThan(0);
    await close.press("Enter");
    await expect(village).toBeFocused();
    await village.press("Enter");
    expect(await scroll()).toBe(0);
    await expect(heading).toBeFocused();
    await expect(close).toBeInViewport({ ratio: 1 });
    await toBottom();
    expect(await scroll()).toBeGreaterThan(0);
    await close.press("Enter");
    const stone = page.getByRole("button", { name: /^Pierre :/ });
    await stone.press("Enter");
    await expect(page.getByRole("heading", { name: "Pierre" })).toBeFocused();
    expect(await scroll()).toBe(0);
    await expect(article).toContainText(/Champ en chantier/);
    await expect(close).toBeInViewport({ ratio: 1 });
    await close.press("Enter");
    await expect(stone).toBeFocused();
  } finally {
    await page.close();
  }
});
