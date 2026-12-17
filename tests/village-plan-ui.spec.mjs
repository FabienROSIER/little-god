import { test, expect } from "@playwright/test";
import { create, tick } from "../src/sim.ts";

test("Le choix du chantier reste lisible et revient après reprise sur mobile", async ({
  browser,
  baseURL,
}) => {
  const state = create(42);
  state.event = 10_000;
  for (let i = 0; i < 232; i++) tick(state);
  for (const person of state.people) person.wait = 10_000;
  expect(state.sites.filter((site) => site.kind === "Maison").length).toBe(3);
  const page = await browser.newPage({
    viewport: { width: 360, height: 800 },
    hasTouch: true,
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  try {
    await page.addInitScript((town) => {
      if (!localStorage.getItem("little-god-v1"))
        localStorage.setItem("little-god-v1", JSON.stringify(town));
    }, state);
    await page.goto(baseURL);
    await page.getByRole("button", { name: "Continuer" }).tap();
    const hint = page.locator("#hint");
    await expect(hint).toContainText("Prochain chantier");
    await hint.tap();
    let village = page.getByRole("dialog");
    await expect(village).toContainText("Champ d’abord");
    await expect(village).toContainText("ouvrir le port plus tôt");
    await page.screenshot({ path: "captures/choix-chantier-champ.png" });
    await village.getByRole("button", { name: "4e maison d’abord" }).tap();
    await expect(village).toBeHidden();
    await page.reload();
    await page.getByRole("button", { name: "Continuer" }).tap();
    await page.locator("#village").tap();
    village = page.getByRole("dialog");
    await expect(village).toContainText("4e maison d’abord");
    await expect(village).toContainText("Le champ viendra après");
    await page.screenshot({ path: "captures/choix-chantier-port.png" });
    const close = village.getByRole("button", { name: "Retour" });
    await expect(close).toBeInViewport();
    await close.tap();
    expect(errors).toEqual([]);
  } finally {
    await page.close();
  }
});

test("Le choix principal du Village est directement touchable sur 320×568", async ({
  browser,
  baseURL,
}) => {
  const town = create(42);
  town.level = 2;
  town.wood = 8;
  town.stone = 4;
  town.sites.push({
    x: -4.9,
    z: -1.3,
    kind: "Maison",
    stock: 10,
    fire: 0,
    built: 1,
    tier: 1,
  });
  const page = await browser.newPage({
    viewport: { width: 320, height: 568 },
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
    await page.locator("#village").tap();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("Champ d’abord pour les vivres");
    const choice = dialog.getByRole("button", { name: "4e maison d’abord" });
    // Do not use locator.tap(): it would scroll an off-screen button into view.
    await expect(choice).toBeInViewport({ ratio: 1 });
    const close = dialog.getByRole("button", { name: "Retour" });
    await expect(close).toBeInViewport({ ratio: 1 });
    expect(await dialog.locator("article").evaluate((el) => el.scrollTop)).toBe(
      0,
    );
    const box = await choice.boundingBox();
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await expect(dialog).toBeHidden();
    const saved = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("little-god-v1")),
    );
    expect(saved.harborFirst).toBe(true);
    expect([saved.wood, saved.stone]).toEqual([8, 4]);
  } finally {
    await page.close();
  }
});
