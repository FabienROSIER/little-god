import { test, expect } from "@playwright/test";

async function newGame(browser, baseURL, viewport) {
  const page = await browser.newPage({
    viewport,
    hasTouch: true,
    isMobile: true,
  });
  await page.goto(baseURL);
  expect(
    await page.evaluate(() => localStorage.getItem("little-god-v1")),
  ).toBeNull();
  const start = page.getByRole("button", { name: "Nouvelle partie" });
  await expect(start).toBeEnabled({ timeout: 45000 });
  await start.tap();
  return page;
}

async function castCount(page) {
  return page.evaluate(() => {
    window.dispatchEvent(new Event("pagehide"));
    const village = JSON.parse(localStorage.getItem("little-god-v1"));
    return { casts: village.casts, energy: village.energy };
  });
}

async function tapSea(page, x, y) {
  // Chromium can adjust a touch to a nearby button; read the actual pointer target.
  await page.evaluate(() => {
    window.seaPointerTarget = undefined;
    document.addEventListener(
      "pointerdown",
      (event) => {
        window.seaPointerTarget = event.target?.tagName;
      },
      { capture: true, once: true },
    );
  });
  await page.touchscreen.tap(x, y);
  expect(await page.evaluate(() => window.seaPointerTarget)).toBe("CANVAS");
}

test("La mer ouverte répond à Pluie et Plantes sans lancer ni dépenser le sort", async ({
  browser,
  baseURL,
}, testInfo) => {
  const page = await newGame(browser, baseURL, { width: 320, height: 568 });
  try {
    const rain = page.locator('nav button[aria-label="Pluie"]');
    const plants = page.locator('nav button[aria-label="Végétation"]');
    const hint = page.locator("#hint");
    await rain.tap();
    await expect(rain).toHaveAttribute("aria-pressed", "true");
    await tapSea(page, 4, 480);
    await expect(hint).toHaveText("Visez la terre ferme");
    await expect(rain).toHaveAttribute("aria-pressed", "true");
    await page.screenshot({
      path: testInfo.outputPath("pluie-mer-ouverte-320.png"),
    });
    await rain.tap();
    await expect(rain).toHaveAttribute("aria-pressed", "false");
    await tapSea(page, 4, 480);
    await expect(hint).not.toContainText("Visez la terre ferme");
    await page.touchscreen.tap(160, 250);
    expect(await castCount(page)).toEqual({ casts: 0, energy: 100 });

    await page.keyboard.press("2");
    await expect(plants).toHaveAttribute("aria-pressed", "true");
    await tapSea(page, 4, 480);
    await expect(hint).toHaveText("Visez la terre ferme");
    await expect(plants).toHaveAttribute("aria-pressed", "true");
    expect(await castCount(page)).toEqual({ casts: 0, energy: 100 });
    await page.screenshot({
      path: testInfo.outputPath("plantes-mer-ouverte-320.png"),
    });
    await page.touchscreen.tap(160, 250);
    await expect(plants).toHaveAttribute("aria-pressed", "false");
    const cast = await castCount(page);
    expect(cast.casts).toBe(1);
    expect(cast.energy).toBeLessThan(100);

    // Spend the energy through real land taps; no low-energy save injection.
    for (let i = 0; i < 18; i++) {
      await page.keyboard.press("2");
      if ((await plants.getAttribute("aria-pressed")) === "false") break;
      await page.touchscreen.tap(160, 250);
      await expect(plants).toHaveAttribute("aria-pressed", "false");
    }
    await expect(hint).toHaveText("Énergie insuffisante");
    const depleted = await castCount(page);
    expect(depleted.casts).toBeGreaterThanOrEqual(6);
    console.info("Énergie épuisée par de vrais lancers :", depleted);
    await page.screenshot({
      path: testInfo.outputPath("plantes-energie-insuffisante-320.png"),
    });
  } finally {
    await page.close();
  }
});

test("Ni balayage ni pincement ne compte comme tentative, même au-dessus de la mer", async ({
  browser,
  baseURL,
}) => {
  const page = await newGame(browser, baseURL, { width: 844, height: 390 });
  try {
    const rain = page.locator('nav button[aria-label="Pluie"]');
    const hint = page.locator("#hint");
    await rain.tap();
    await tapSea(page, 64, 191);
    await expect(hint).toHaveText("Visez la terre ferme");
    await rain.tap();
    await rain.tap();
    const guidance = await hint.textContent();
    expect(guidance).toContain("Pluie ·");
    const cdp = await page.context().newCDPSession(page);
    const send = (type, touchPoints) =>
      cdp.send("Input.dispatchTouchEvent", { type, touchPoints });
    await send("touchStart", [{ x: 64, y: 191 }]);
    await send("touchMove", [{ x: 108, y: 198 }]);
    await send("touchEnd", []);
    await expect(hint).toHaveText(guidance);
    await send("touchStart", [
      { x: 71, y: 201 },
      { x: 111, y: 201 },
    ]);
    await send("touchMove", [
      { x: 51, y: 201 },
      { x: 131, y: 201 },
    ]);
    await send("touchEnd", []);
    await expect(hint).toHaveText(guidance);
    await expect(rain).toHaveAttribute("aria-pressed", "true");
    expect(await castCount(page)).toEqual({ casts: 0, energy: 100 });
  } finally {
    await page.close();
  }
});
