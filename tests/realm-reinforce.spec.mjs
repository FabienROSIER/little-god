import { test, expect } from "@playwright/test";
import { generate } from "../src/realm.ts";
import { prepareSylve } from "./fixtures/sylve.mjs";

test("L’offensive ralentit depuis ×4 pour rendre le renfort allié lisible au toucher", async ({
  browser,
  baseURL,
}) => {
  const town = prepareSylve();
  const page = await browser.newPage({
    viewport: { width: 320, height: 640 },
    hasTouch: true,
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  try {
    await page.addInitScript(
      (state) => localStorage.setItem("little-god-v1", JSON.stringify(state)),
      town,
    );
    await page.goto(baseURL);
    await page.getByRole("button", { name: "Continuer" }).tap();
    await page.locator("#pause").tap();
    await page.locator("#archipel").tap();
    await page.locator("#seaSpeed").tap();
    await page.locator("#seaSpeed").tap();
    await expect(page.locator("#seaSpeed")).toHaveText("×4");
    await page.locator("#land-5").tap();
    const attack = page.locator("[data-action=attack]");
    const group = page.getByRole("dialog", { name: "Sylve" });
    const readSave = () =>
      page.evaluate(() => localStorage.getItem("little-god-v1"));
    await expect(page.locator("#seaPause")).toHaveAttribute(
      "aria-label",
      "Reprendre",
    );
    const beforeAttack = await readSave();
    await attack.tap();
    await expect(group).toContainText(/Force \d+ contre \d+/);
    await expect(group).toContainText(
      /Cendre · 9 s · \+6 si le renfort arrive/,
    );
    await expect(group).toContainText("3 habitants mobilisés, 6 vivres locaux");
    expect(await readSave()).toBe(beforeAttack);
    await group.getByRole("button", { name: "Retour" }).tap();
    expect(await readSave()).toBe(beforeAttack);
    await attack.tap();
    await group.getByRole("button", { name: "Confirmer" }).tap();
    await expect(page.locator("#seaSpeed")).toHaveText("×1");
    const outbound = JSON.parse(await readSave());
    expect(
      outbound.realm.ships.some((ship) => ship.mission === "support"),
    ).toBe(false);
    expect(outbound.realm.lands[3].town.food).toBe(
      JSON.parse(beforeAttack).realm.lands[3].town.food,
    );

    const panel = page.locator("#info");
    await expect(
      panel.getByRole("heading", { name: "Appui naval" }),
    ).toBeVisible();
    const ally = panel.locator("[data-action=reinforce-3]");
    const colony = panel.locator("[data-action=reinforce-1]");
    for (const action of [colony, ally]) {
      await expect(action).toBeEnabled();
      expect(
        await action.evaluate((el) => {
          const info = el.closest("#info");
          const clip = info.getBoundingClientRect();
          const rect = el.getBoundingClientRect();
          const hit = document.elementFromPoint(
            rect.left + rect.width / 2,
            rect.top + rect.height / 2,
          );
          return (
            info.scrollTop === 0 &&
            rect.top >= clip.top &&
            rect.bottom <= clip.bottom &&
            el.contains(hit)
          );
        }),
        "L’action doit être visible et touchable sans faire défiler la fiche",
      ).toBe(true);
    }
    await expect(colony).toContainText("Opale");
    await expect(colony).toContainText("16 s");
    await expect(ally).toContainText("Cendre");
    await expect(ally).toContainText("3 habitants · 6 vivres locaux · 9 s");
    await expect(ally).toContainText("défense −2");
    await page.screenshot({
      path: "captures/appui-naval-choix.png",
      animations: "disabled",
    });
    await ally.tap();
    await expect(
      panel.locator(".voyage").filter({ hasText: "Renfort de Cendre" }),
    ).toContainText("9 s");
    const save = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("little-god-v1")),
    );
    const escort = save.realm.ships.find((ship) => ship.mission === "support");
    expect(escort.from).toBe(3);
    expect(escort.to).toBe(5);
    expect(escort.god).toBe(1);
    expect(escort.detachment.crew).toHaveLength(3);
    expect(save.realm.lands[3].pop).toBe(town.realm.lands[3].pop - 3);
    await page.screenshot({
      path: "captures/appui-naval-en-mer.png",
      animations: "disabled",
    });
    expect(errors).toEqual([]);
  } finally {
    await page.close();
  }
});

test("l’ancienne carte montre la force actuelle, les deux ETA et l’appui prévu au toucher", async ({
  browser,
  baseURL,
}) => {
  const page = await browser.newPage({
    viewport: { width: 320, height: 640 },
    hasTouch: true,
    isMobile: true,
  });
  const town = prepareSylve(true);
  try {
    await page.addInitScript(
      (state) => localStorage.setItem("little-god-v1", JSON.stringify(state)),
      town,
    );
    await page.goto(baseURL);
    await page.getByRole("button", { name: "Continuer" }).tap();
    await page.locator("#pause").tap();
    await page.locator("#archipel").tap();
    await page.locator("#land-5").tap();
    await page.locator("[data-action=attack]").tap();
    await page.getByRole("button", { name: "Confirmer", exact: true }).tap();

    const panel = page.locator("#info");
    const fullyVisible = (locator) =>
      locator.evaluate((el) => {
        const clip = el.closest("#info").getBoundingClientRect();
        const row = el.getBoundingClientRect();
        return row.top >= clip.top && row.bottom <= clip.bottom;
      });
    // Real taps at the current visible coordinates; no Playwright auto-scroll for the appui choices.
    for (const id of [3, 1]) {
      const button = panel.locator(`[data-action=reinforce-${id}]`);
      await expect(button).toBeEnabled();
      const hit = await button.evaluate((el) => {
        const info = el.closest("#info");
        const clip = info.getBoundingClientRect();
        const b = el.getBoundingClientRect();
        const x = b.left + b.width / 2;
        const y = b.top + b.height / 2;
        return {
          x,
          y,
          visible:
            info.scrollTop === 0 &&
            b.top >= clip.top &&
            b.bottom <= clip.bottom &&
            el.contains(document.elementFromPoint(x, y)),
        };
      });
      expect(
        hit.visible,
        `Renfort ${id} visible en entier sans défilement`,
      ).toBe(true);
      await page.touchscreen.tap(hit.x, hit.y);
      if (id === 3) {
        const projected = panel.locator(".support-forecast");
        const allyVoyage = panel
          .locator(".voyage")
          .filter({ hasText: "Cendre" });
        await expect(projected).toHaveText(/41 si le renfort arrive/);
        await expect(allyVoyage).toHaveText(/\b9 s\b/);
        expect(
          await fullyVisible(projected),
          "prévision visible dès le premier envoi",
        ).toBe(true);
        expect(
          await fullyVisible(allyVoyage),
          "ETA de Cendre visible à côté du renfort restant",
        ).toBe(true);
        await page.screenshot({
          path: "captures/appui-naval-projection-un-renfort.png",
          animations: "disabled",
        });
      }
    }
    const saved = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("little-god-v1")),
    );
    expect(
      saved.realm.ships
        .filter((f) => f.mission === "support")
        .map((f) => f.from),
    ).toEqual([3, 1]);
    // Ships launched after the resume use the new geometry, unlike fleets
    // already at sea in a historical save (covered by the migration tests).
    expect(saved.realm.lands.map(({ x, z }) => [x, z])).toEqual(
      generate(town.seed).lands.map(({ x, z }) => [x, z]),
    );
    expect(
      saved.realm.ships
        .filter((f) => f.mission === "support")
        .map((f) => f.arrival - f.start),
    ).toEqual([90, 159]);
    await expect(
      panel.getByRole("heading", { name: "Appui naval" }),
    ).toBeVisible({ timeout: 2000 });
    const indicators = [
      [panel.locator(".danger"), /Force actuelle · 35 contre 37/],
      [panel.locator(".support-forecast"), /47 si les renforts arrivent/],
      [panel.locator(".voyage").filter({ hasText: "Cendre" }), /\b9 s\b/],
      [panel.locator(".voyage").filter({ hasText: "Opale" }), /\b16 s\b/],
    ];
    for (const [locator, copy] of indicators) {
      await expect(locator).toHaveText(copy);
      expect(await fullyVisible(locator)).toBe(true);
    }
    await page.screenshot({
      path: "captures/appui-naval-projection-ancienne-carte.png",
      animations: "disabled",
    });
    await panel.locator("[data-action=recall]").tap();
    await expect(panel.locator(".support-forecast")).toHaveCount(0);
  } finally {
    await page.close();
  }
});
