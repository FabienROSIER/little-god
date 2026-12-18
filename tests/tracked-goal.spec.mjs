import { expect, test } from "@playwright/test";
import { create, populate } from "../src/sim.ts";
import { advance, realm } from "../src/realm.ts";
import { takeOrder } from "../src/turning-point.ts";

for (const viewport of [{ width: 320, height: 568 }, { width: 844, height: 390 }]) {
  test("Suivre une victoire est persistant et ne donne aucun ordre · " + viewport.width, async ({ browser, baseURL }, info) => {
    const town = create(42);
    town.level = 5;
    const r = realm(town);
    r.earned = 340;
    r.victories.push("Foi");
    r.lands[1].owner = 0;
    realm(town);
    const page = await browser.newPage({ viewport, hasTouch: true, isMobile: true });
    try {
      await page.goto(baseURL);
      await page.evaluate((s) => localStorage.setItem("little-god-v1", JSON.stringify(s)), town);
      await page.reload();
      const resume = async () => {
        await expect(page.getByRole("button", { name: "Continuer" })).toBeEnabled({ timeout: 45_000 });
        await page.evaluate(() => {
          document.querySelector("#resume").click();
          document.querySelector("#pause").click();
        });
        await page.locator("#archipel").tap();
        await page.locator("#report").tap();
      };
      const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem("little-god-v1")));
      const essentials = (s) => ({
        treasury: [s.wood, s.food, s.stone, s.energy, s.glory, s.realm.gold, s.realm.earned],
        ships: s.realm.ships, pacts: s.realm.pacts, history: s.realm.history,
        routes: s.realm.lands.map(l => l.route), victories: s.realm.victories, world: s.seed,
      });
      await resume();
      const prior = await saved();
      const panel = page.locator("#info");
      await panel.getByRole("button", { name: "Suivre Commerce", exact: true }).tap();
      await expect(page.locator("#report")).toHaveAccessibleName(/Objectif suivi : Commerce/);
      const objective = panel.locator("[data-campaign-goal]");
      await expect(objective).toContainText("Campagne gagnée");
      await expect(objective).toContainText("14 bois · 8 or");
      expect(essentials(await saved())).toEqual(essentials(prior));
      expect((await saved()).realm.goalPath).toBe("Commerce");
      await objective.getByRole("button", { name: "Voir le port", exact: true }).tap();
      await expect(panel.locator('[data-action="route"]')).toBeVisible();
      expect(essentials(await saved())).toEqual(essentials(prior));
      await page.reload();
      await resume();
      await expect(objective).toContainText("Objectif suivi : Commerce");
      await expect(panel.locator('[data-action="ascend"]')).toBeAttached();
      await page.screenshot({path: info.outputPath("objectif-suivi.png")});
      const territory = panel.getByRole("button", { name: "Suivre Territoire", exact: true });
      if (viewport.width === 844) {
        await territory.focus();
        await territory.press("Enter");
        const updatedGoal = objective.getByRole("heading", { name: "Objectif suivi : Territoire" });
        await expect(updatedGoal).toBeFocused();
        await expect(updatedGoal).toBeInViewport();
      } else {
        await territory.tap();
      }
      expect((await saved()).realm.goalPath).toBe("Territoire");
      expect(essentials(await saved())).toEqual(essentials(prior));
      await panel.getByRole("button", { name: "Ne plus suivre Territoire", exact: true }).tap();
      await expect(objective).toContainText("Titre obtenu : Foi");
      expect((await saved()).realm.goalPath).toBeUndefined();
      expect(essentials(await saved())).toEqual(essentials(prior));
    } finally { await page.close(); }
  });
}

test("Suivre un cap dans Et si… ? ne touche pas à la vraie campagne", async ({ browser, baseURL }) => {
  const town = create(42);
  Object.assign(town, { level: 5, wood: 80, stone: 60, food: 140 });
  populate(town, 12 - town.people.length);
  const r = realm(town);
  takeOrder(town, 1, "settle");
  expect(town.turningPoint).toBeTruthy();
  while (r.lands[1].owner !== 0 && r.time < 300) advance(town);
  expect(r.lands[1].owner).toBe(0);
  r.victories.push("Commerce");
  r.goalPath = "Territoire";
  const page = await browser.newPage({ viewport: { width: 320, height: 568 }, hasTouch: true });
  const raw = JSON.stringify(town);
  try {
    await page.addInitScript(saved => {
      if (!localStorage.getItem("little-god-v1")) localStorage.setItem("little-god-v1", saved);
    }, raw);
    await page.goto(baseURL + "#bifurcation");
    await expect(page.locator("#practice-exit")).toBeVisible({ timeout: 30_000 });
    await page.locator("#report").tap();
    const panel = page.locator("#info");
    await panel.getByRole("button", { name: "Suivre Commerce", exact: true }).tap();
    await expect(panel.locator("[data-campaign-goal]")).toContainText("Objectif suivi : Commerce");
    expect(await page.evaluate(() => localStorage.getItem("little-god-v1"))).toBe(raw);
    await page.locator("#practice-exit").tap();
    await page.getByRole("button", { name: "Quitter l’essai" }).tap();
    await expect(page.getByRole("button", { name: "Continuer" })).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem("little-god-v1"))).toBe(raw);
  } finally { await page.close(); }
});

test("Stockage bloqué : le cap reste inchangé et explique le refus", async ({ browser, baseURL }) => {
  const town = create(42);
  town.level = 5;
  realm(town).goalPath = "Foi";
  const page = await browser.newPage({ viewport: { width: 320, height: 568 }, hasTouch: true });
  const raw = () => page.evaluate(() => localStorage.getItem("little-god-v1"));
  try {
    await page.addInitScript(saved => {
      if (!localStorage.getItem("little-god-v1")) localStorage.setItem("little-god-v1", JSON.stringify(saved));
    }, town);
    await page.goto(baseURL);
    await expect(page.getByRole("button", { name: "Continuer" })).toBeEnabled({ timeout: 45_000 });
    await page.evaluate(() => {
      document.querySelector("#resume").click();
      document.querySelector("#pause").click();
    });
    await page.locator("#archipel").tap();
    await page.locator("#report").tap();
    await expect(page.locator("#report")).toHaveAccessibleName(/Objectif suivi : Foi/);
    const before = await raw();
    await page.evaluate(() => {
      const set = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (key === "little-god-v1") throw new DOMException("stockage bloqué pour l’essai", "SecurityError");
        return set.call(this, key, value);
      };
    });
    const panel = page.locator("#info");
    await panel.getByRole("button", { name: "Suivre Commerce", exact: true }).tap();
    await expect(page.locator("#report")).toHaveAccessibleName(/Objectif suivi : Foi/);
    const feedback = panel.locator("[data-goal-save-warning]");
    await expect(feedback).toHaveAttribute("role", "status");
    await expect(feedback).toBeInViewport();
    await expect(feedback).toContainText("Objectif inchangé");
    await expect(feedback).toContainText("Vérifie le stockage local");
    await expect(page.locator("#dispatch")).not.toContainText("Objectif inchangé");
    expect(await raw()).toBe(before);
  } finally { await page.close(); }
});
