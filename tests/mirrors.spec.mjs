import { test, expect } from "@playwright/test";
import { create } from "../src/sim.ts";

test("Miroirs : une vraie touche referme le premier duo et n’altère pas les anciens records", async ({
  browser,
  baseURL,
}) => {
  const page = await browser.newPage({
    viewport: { width: 360, height: 800 },
    deviceScaleFactor: 0.75,
    hasTouch: true,
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  const old = {
    record: 1570,
    hard: 830,
    day: Math.floor(Date.now() / 86400000),
    daily: 2040,
    wins: 4,
    dawns: 1,
    medals: 1,
    winter: 280,
    refuge: 2520,
  };
  await page.addInitScript(
    ({ village, old }) => {
      localStorage.setItem("little-god-v1", JSON.stringify(village));
      localStorage.setItem("little-god-trials-v1", JSON.stringify(old));
    },
    { village: create(42), old },
  );
  await page.goto(baseURL);
  const button = (name) =>
    page.getByRole("button", { name, exact: typeof name === "string" });
  // Enter/exit route setup uses the same buttons without waiting on WebGL
  // compositor stability. The spell and the rift below receive real touches.
  const activate = (loc, timeout) =>
    loc.evaluate((item) => item.click(), undefined, { timeout });
  await activate(button("Continuer"));
  await activate(page.locator("#pause"));
  await activate(page.locator("#options"));
  await activate(button("Qualité · Auto"));
  await activate(page.locator("#close"));
  const snapshot = () =>
    page.evaluate(() => {
      window.dispatchEvent(new Event("pagehide"));
      return [
        localStorage.getItem("little-god-v1"),
        localStorage.getItem("little-god-trials-v1"),
      ];
    });
  const before = await snapshot();

  await activate(page.locator("#trials"));
  await activate(button(/Failles en miroir · 0 pts/), 7000);
  await expect(page.getByRole("dialog")).toContainText(/6 des 9 paires/);
  await activate(button("Entrer dans les miroirs"));
  await expect(page.locator("#halt")).toBeFocused();
  await expect(page.locator("#score")).toContainText("Échos 0/6");
  const pending = page.locator('#rifts button[data-mirror="pending"]');
  await expect(pending).toHaveCount(1);
  const label = await pending.getAttribute("aria-label");
  expect(label).toContain("sœur en approche");
  const power = label.split(" · ")[1];
  await page
    .locator("#spells")
    .getByRole("button", { name: power, exact: true })
    .tap();

  const ready = page.getByRole("button", { name: /Miroir A · écho prêt/ });
  await expect(ready).toHaveCount(2, { timeout: 30000 });
  const area = await ready.first().boundingBox();
  expect(area?.width).toBeGreaterThanOrEqual(44);
  // Capture coordinates and send a real touch now: a screenshot or the
  // locator's actionability retries would eat a time-limited first link.
  await page.touchscreen.tap(area.x + area.width / 2, area.y + area.height / 2);
  await expect(page.locator("#score")).toContainText("Échos 1/6");
  await expect(ready).toHaveCount(0);
  await page.screenshot({ path: "captures/miroirs-premier-echo.png" });

  await activate(page.locator("#halt"));
  await expect(page.getByRole("dialog")).toContainText("1/6 échos");
  await activate(button("Quitter ce défi"));
  await expect(button(/Partie aléatoire · 1570 pts/)).toBeVisible();
  await expect(button(/Défi du jour · 2040 pts/)).toBeVisible();
  await activate(button("Retour à l’île"));
  expect(await snapshot()).toEqual(before);
  expect(errors).toEqual([]);
  await page.close();
});
