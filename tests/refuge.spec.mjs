import { test, expect } from "@playwright/test";
import { create } from "../src/sim.ts";

test("Le Refuge du col se joue au toucher sans changer la sauvegarde du village", async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(180000);
  const page = await browser.newPage({
    viewport: { width: 360, height: 800 },
    hasTouch: true,
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  const village = create(42);
  village.wood = 12;
  await page.addInitScript((state) => {
    localStorage.setItem("little-god-v1", JSON.stringify(state));
    localStorage.setItem(
      "little-god-trials-v1",
      JSON.stringify({ dawns: 1, winter: 280 }),
    );
  }, village);
  await page.goto(baseURL);
  await page.getByRole("button", { name: "Continuer" }).tap();
  await page.locator("#pause").tap();
  const snapshots = () =>
    page.evaluate(() => {
      window.dispatchEvent(new Event("pagehide"));
      return [
        localStorage.getItem("little-god-v1"),
        localStorage.getItem("little-god-trials-v1"),
      ];
    });
  const before = await snapshots();

  await page.locator("#trials").tap();
  await page.getByRole("button", { name: /Grand Hiver · 280 pts/ }).tap();
  await page.getByRole("button", { name: /Refuge du col · 0 pts/ }).tap();
  await expect(page.locator("#card")).toContainText(/2 des 3 convois/);
  await expect(page.locator("#card")).toContainText("copie");
  await page.getByRole("button", { name: "Entrer au refuge" }).tap();
  const score = page.locator("#score");
  await expect(score).toContainText("Refuge 0/2");
  const fire = page.getByRole("button", { name: "Éteindre", exact: true });
  await fire.tap({ timeout: 55000 });
  const convoy = page.getByRole("button", { name: "Livrer 12 bois au refuge" });
  await expect(convoy).toBeVisible({ timeout: 55000 });
  await expect(page.locator("#advice")).toContainText("Convoi");
  const area = await convoy.boundingBox();
  expect(area?.width).toBeGreaterThanOrEqual(44);
  await convoy.tap();
  await expect(score).toContainText("24 bois");
  await expect(score).toContainText("Refuge 1/2");
  await expect(convoy).toHaveCount(0);

  await page.locator("#halt").tap();
  await expect(page.locator("#card")).toContainText("1/2 livraisons");
  await page.getByRole("button", { name: "Quitter ce défi" }).tap();
  await page.getByRole("button", { name: "Retour à l’île" }).tap();
  await expect(page.locator("nav")).toBeVisible();
  expect(await snapshots()).toEqual(before);
  expect(errors).toEqual([]);
  await page.close();
});
