import { test, expect } from "@playwright/test";
import { create } from "../src/sim.ts";

test("Retrouver le son coupé et la qualité Éco après avoir rouvert l’île au toucher", async ({
  browser,
  baseURL,
}) => {
  const page = await browser.newPage({
    viewport: { width: 320, height: 568 },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 2,
  });
  const faults = [];
  page.on("pageerror", (error) => faults.push(error.message));
  try {
    await page.addInitScript((state) => {
      if (!localStorage.getItem("little-god-v1"))
        localStorage.setItem("little-god-v1", JSON.stringify(state));
      window.audioCreated = 0;
      window.AudioContext = new Proxy(window.AudioContext, {
        construct(real, args, ctor) {
          window.audioCreated++;
          return Reflect.construct(real, args, ctor);
        },
      });
    }, create(42));
    await page.goto(baseURL);
    await page.getByRole("button", { name: "Continuer", exact: true }).tap();
    await page.locator("#options").tap();
    const modal = page.getByRole("dialog", { name: "Réglages" });
    await modal.getByRole("button", { name: "Son · Actif", exact: true }).tap();
    await modal
      .getByRole("button", { name: "Qualité · Auto", exact: true })
      .tap();
    await expect(
      modal.getByRole("button", { name: "Qualité · Éco", exact: true }),
    ).toBeVisible();
    await page.screenshot({ path: "captures/reglages-eco.png" });
    await page.reload();
    await page.getByRole("button", { name: "Continuer", exact: true }).tap();
    await page.locator("#options").tap();
    await expect(
      modal.getByRole("button", { name: "Son · Coupé", exact: true }),
    ).toBeVisible();
    await expect(
      modal.getByRole("button", { name: "Qualité · Éco", exact: true }),
    ).toBeVisible();
    expect(
      await page.evaluate(() => ({
        audio: window.audioCreated,
        width: document.querySelector("canvas").width,
        screen: innerWidth,
        seed: JSON.parse(localStorage.getItem("little-god-v1")).seed,
      })),
    ).toEqual({ audio: 0, width: 272, screen: 320, seed: 42 });
    await modal.getByRole("button", { name: "Son · Coupé", exact: true }).tap();
    await expect(
      modal.getByRole("button", { name: "Son · Actif", exact: true }),
    ).toBeVisible();
    expect(await page.evaluate(() => window.audioCreated)).toBe(1);
    expect(faults).toEqual([]);
  } finally {
    await page.close();
  }
});
