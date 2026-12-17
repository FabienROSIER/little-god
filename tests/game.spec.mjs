import { create, tick } from "../src/sim.ts";
import { test, expect } from "@playwright/test";
for (const [name, width, height] of [
  ["paysage", 844, 390],
  ["portrait", 390, 844],
  ["bureau", 1440, 900],
]) {
  test(name, async ({ browser, baseURL }) => {
    const page = await browser.newPage({
      viewport: { width, height },
      hasTouch: true,
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    page.on("response", (r) => {
      if (r.status() >= 400) errors.push(r.url());
    });
    const capture = async (id) => {
      const bytes = await page.screenshot({
        path: "captures/" + name + "-" + id + ".png",
      });
      const shades = await page.evaluate(async (png) => {
        const img = new Image();
        img.src = "data:image/png;base64," + png;
        await img.decode();
        const c = document.createElement("canvas").getContext("2d");
        c.drawImage(img, 0, 0, 100, 60);
        const pixels = c.getImageData(20, 15, 60, 30).data,
          colors = new Set();
        for (let i = 0; i < pixels.length; i += 4)
          colors.add(
            (pixels[i] >> 4) * 256 +
              (pixels[i + 1] >> 4) * 16 +
              (pixels[i + 2] >> 4),
          );
        return colors.size;
      }, bytes.toString("base64"));
      expect(shades).toBeGreaterThan(20);
    };
    await page.goto(baseURL);
    await expect(page.locator("#new")).toBeEnabled({ timeout: 45000 });
    await capture("titre");
    await page.tap("#new");
    await expect(page.locator("nav")).toBeVisible();
    await capture("ile");
    await page.tap("button[aria-label=Pluie]");
    const cx = Math.round(width / 2),
      cy = Math.round(height * 0.44);
    if (name === "paysage") {
      const cdp = await page.context().newCDPSession(page);
      const send = (type, touchPoints) =>
        cdp.send("Input.dispatchTouchEvent", { type, touchPoints });
      await send("touchStart", [
        { x: cx - 45, y: cy },
        { x: cx + 45, y: cy },
      ]);
      await send("touchMove", [
        { x: cx - 110, y: cy },
        { x: cx + 110, y: cy },
      ]);
      await send("touchEnd", []);
      await expect(page.locator("#energy")).toContainText("100 / 100");
      await expect(page.locator("nav .active")).toContainText("Pluie");
      await capture("village");
    }
    await page.touchscreen.tap(cx, cy);
    await expect(page.locator("nav .active")).toHaveCount(0);
    await page.tap("#pause");
    await capture("pluie");
    await page.evaluate(() => window.dispatchEvent(new Event("pagehide")));
    const s = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("little-god-v1")),
    );
    expect(s.casts).toBe(1);
    if (name === "paysage") {
      await page.addInitScript((s) => {
        s.glory = 100;
        s.t = 2200;
        s.event = 3000;
        localStorage.setItem("little-god-v1", JSON.stringify(s));
      }, s);
    }
    await page.reload();
    await page.tap("#resume");
    await page.tap("#journal");
    await expect(page.locator("article")).toContainText("Pluie");
    await page.tap("#close");
    if (name === "paysage") {
      await expect(page.locator("body")).toHaveAttribute(
        "data-physics",
        "ready",
      );
      await capture("nuit");
      await page.tap('button[aria-label="Météorite"]');
      await page.touchscreen.tap(cx, cy);
      await expect(page.locator("nav .active")).toHaveCount(0);
      await page.tap("#pause");
      await capture("impact");
      await page.tap("#journal");
      await expect(page.locator("article")).toContainText("Météorite");
      await page.tap("#close");
    }
    if (name === "bureau") {
      const city = create(42);
      for (let i = 0; i < 12400; i++) tick(city);
      city.t = 12400;
      city.event = 13000;
      await page.addInitScript(
        (state) => localStorage.setItem("little-god-v1", JSON.stringify(state)),
        city,
      );
      await page.reload();
      await page.click("#resume");
      await capture("crepuscule");
      await page.click("#home");
      await expect(page.locator("#home")).toHaveAttribute(
        "aria-label",
        "Recentrer",
      );
      await page.waitForTimeout(1400);
      await capture("quartiers");
      await page.click("#home");
      await page.waitForTimeout(1400);
      await page.click("#options");
      await page.getByText("Observer sans interface").click();
      await expect(page.locator("nav")).toBeHidden();
      await capture("observation");
      await page.mouse.click(cx, cy);
      await expect(page.locator("nav")).toBeVisible();
    }
    expect(errors).toEqual([]);
    await page.close();
  });
}

test("Défi tactile, pause et retour sans modifier le village", async ({
  browser,
  baseURL,
}) => {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
  });
  const errors = [];
  page.on("pageerror", (err) => errors.push(String(err)));
  await page.goto(baseURL);
  await page.tap("#new");
  await page.tap("#pause");
  const snapshot = () =>
    page.evaluate(() => {
      window.dispatchEvent(new Event("pagehide"));
      return localStorage.getItem("little-god-v1");
    });
  const before = await snapshot();
  await page.tap("#trials");
  await page.getByText(/^Défi du jour/).tap();
  const target = page.locator(".rift").first();
  const power = (await target.getAttribute("aria-label")).split(" · ")[1];
  await page.locator('#spells [aria-label="' + power + '"]').tap();
  await target.tap();
  await expect(page.locator("#score")).not.toHaveText("0 pts");
  await page.tap("#halt");
  await expect(page.locator("#card")).toContainText("Temps suspendu");
  await page.getByText("Quitter ce défi").tap();
  await page.getByText("Retour à l’île").tap();
  await expect(page.locator("nav")).toBeVisible();
  expect(await snapshot()).toBe(before);
  expect(errors).toEqual([]);
  await page.close();
});

test("Le Grand Hiver est accessible depuis la progression et l’Aube se dépense dans les chroniques", async ({
  browser,
  baseURL,
}) => {
  const page = await browser.newPage({
    viewport: { width: 844, height: 390 },
    hasTouch: true,
  });
  const errors = [];
  page.on("pageerror", (err) => errors.push(String(err)));
  const village = create(42);
  village.dry = 800;
  village.energy = 17;
  await page.addInitScript((state) => {
    localStorage.setItem("little-god-v1", JSON.stringify(state));
    localStorage.setItem("little-god-trials-v1", JSON.stringify({ dawns: 1 }));
  }, village);
  await page.goto(baseURL);
  await page.tap("#resume");
  await page.tap("#pause");
  const save = () =>
    page.evaluate(() => {
      window.dispatchEvent(new Event("pagehide"));
      return JSON.parse(localStorage.getItem("little-god-v1"));
    });
  const before = await save();
  await page.tap("#village");
  await expect(page.locator("article")).toContainText("Objectif");
  await page.getByRole("button", { name: "Voir Le Grand Hiver" }).tap();
  await expect(page.locator("#card")).toContainText("copie");
  await page.getByRole("button", { name: "Entrer dans l’hiver" }).tap();
  await page.tap("#halt");
  await page.getByRole("button", { name: "Quitter ce défi" }).tap();
  await page.getByRole("button", { name: "Retour à l’île" }).tap();
  expect(await save()).toEqual(before);

  await page.tap("#journal");
  await expect(page.locator("article")).toContainText("sécheresse");
  await expect(
    page.getByRole("button", { name: "Voir Le Grand Hiver" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Utiliser une Aube (1)" }).tap();
  const after = await save();
  expect(after.dry).toBe(0);
  expect(after.energy).toBe(100);
  expect(after.level).toBe(before.level);
  expect(after.t).toBe(before.t);
  await page.tap("#journal");
  await expect(
    page.getByRole("button", { name: /Utiliser une Aube/ }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Voir Le Grand Hiver" }),
  ).toHaveCount(0);
  expect(errors).toEqual([]);
  await page.close();
});
