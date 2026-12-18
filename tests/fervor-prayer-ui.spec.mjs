import { test, expect } from "@playwright/test";
import { cast, create, request, tick } from "../src/sim.ts";

function firstBlessingPrayer() {
  const village = create(678);
  while (village.t < 695) {
    const prayer = request(village);
    if (prayer?.i === 0) cast(village, 0, prayer.target ?? { x: 0, z: 0 });
    if (prayer?.i === 2) cast(village, 2, { x: 0, z: 0 });
    tick(village);
  }
  // Preserve the actual jobs and poses from the first unlocked prayer during the touch test.
  village.food = 40;
  village.event = 99999;
  for (const villager of village.people) villager.wait = 9999;
  expect(Math.floor(village.glory)).toBe(15);
  expect(request(village)?.i).toBe(3);
  return village;
}

async function shownCenter(button) {
  const box = await button.boundingBox();
  expect(box).not.toBeNull();
  const x = Math.round(box.x + box.width / 2);
  const y = Math.round(box.y + box.height / 2);
  expect(
    await button.evaluate(
      (element, [x, y]) => element.contains(document.elementFromPoint(x, y)),
      [x, y],
    ),
  ).toBe(true);
  return [x, y];
}

async function tapShown(page, button) {
  await page.touchscreen.tap(...(await shownCenter(button)));
}

// The saved builders are gathered by the unfinished house at x≈3.8,z≈0.4.
for (const [view, width, height, target] of [
  ["portrait", 320, 568, [213, 249]],
  ["paysage", 667, 375, [390, 161]],
]) {
  test(`La Ferveur indique la Bénédiction utile avant le lancer (${view})`, async ({
    browser,
    baseURL,
  }, testInfo) => {
    const village = firstBlessingPrayer();
    const page = await browser.newPage({
      viewport: { width, height },
      hasTouch: true,
      isMobile: true,
    });
    try {
      await page.addInitScript(
        (saved) => localStorage.setItem("little-god-v1", JSON.stringify(saved)),
        village,
      );
      await page.goto(baseURL);
      const resume = page.getByRole("button", { name: "Continuer" });
      await expect(resume).toBeEnabled({ timeout: 45000 });
      await tapShown(page, resume);
      const resource = page.getByRole("button", { name: /^Ferveur/ });
      await expect(page.locator("#journal")).toContainText(
        "Bénir les bâtisseurs",
      );
      await tapShown(page, resource);
      const dialog = page.getByRole("dialog", { name: "Ferveur" });
      const text = dialog.locator("#modal-description");
      await expect(text).toContainText(
        /Bénis les bâtisseurs.*25 énergie.*35 s/,
      );
      await expect(text).not.toContainText("débloquer Foudre");
      await expect(text).toContainText(
        "La croyance des habitants fait monter la ferveur",
      );
      await expect(text).toContainText(
        "la ferveur débloque et l’énergie paie les sorts",
      );
      await page.screenshot({
        path: testInfo.outputPath(`ferveur-avant-${view}.png`),
      });

      const prepare = dialog.getByRole("button", {
        name: "Préparer la bénédiction",
        exact: true,
      });
      if (view === "paysage") {
        // A short landscape viewport must not tuck the action under the scroll.
        await page.setViewportSize({ width: 568, height: 320 });
        await shownCenter(prepare);
        await page.setViewportSize({ width, height });
      }
      await tapShown(page, prepare);
      await expect(dialog).toBeHidden();
      await expect(page.locator("#energy b")).toContainText("100 / 100");
      const snapshot = () =>
        page.evaluate(() => {
          window.dispatchEvent(new Event("pagehide"));
          return JSON.parse(localStorage.getItem("little-god-v1"));
        });
      const before = await snapshot();
      expect(before.casts).toBe(village.casts);
      await page.touchscreen.tap(...target);
      await expect(page.locator("#hint")).toContainText(
        "Prière exaucée · +8 ferveur",
      );
      const after = await snapshot();
      expect(after.casts).toBe(before.casts + 1);
      expect(after.energy).toBeGreaterThanOrEqual(75);
      expect(after.energy).toBeLessThan(80); // the live gauge already regenerates
      expect(after.glory - before.glory).toBeGreaterThanOrEqual(8);
      expect(after.glory - before.glory).toBeLessThan(10);
      expect(after.log.some((entry) => /bénis · 35 s/.test(entry))).toBe(true);
      await page.screenshot({
        path: testInfo.outputPath(`ferveur-apres-${view}.png`),
      });
      await tapShown(page, resource);
      await expect(text).toContainText(/30 de ferveur pour débloquer Foudre/);
      await expect(text).not.toContainText("Bénis les bâtisseurs");
      console.info(
        `${view} : ${before.energy} → ${after.energy.toFixed(2)} énergie, +${(after.glory - before.glory).toFixed(2)} ferveur, effet réel 35 s.`,
      );
    } finally {
      await page.close();
    }
  });
}
