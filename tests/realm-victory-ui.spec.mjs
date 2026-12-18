import { expect, test } from "@playwright/test";
import { generate, totals } from "../src/realm.ts";
import { create } from "../src/sim.ts";

for (const viewport of [
  { width: 320, height: 568 },
  { width: 844, height: 390 },
]) {
  test(
    "Le rapport distingue progression du royaume et coût des actions · " +
      viewport.width,
    async ({ browser, baseURL }, testInfo) => {
      const page = await browser.newPage({ viewport, hasTouch: true });
      try {
        const town = create(42);
        Object.assign(town, { level: 5, event: 99999, birth: 99999 });
        town.people.forEach((person) => (person.wait = 99999));
        const realm = (town.realm = generate(42));
        Object.assign(realm, {
          rank: 7,
          time: 40,
          next: 99999,
          earned: 83,
          rituals: 2,
          pacts: [1],
        });
        realm.lands[0].pop = town.people.length;
        Object.assign(realm.lands[1], {
          known: true,
          owner: 0,
          route: true,
          faith: 71,
        });
        Object.assign(realm.lands[2], { known: true, owner: 1, faith: 44 });
        Object.assign(realm.lands[3], { known: false, owner: 2, faith: 33 });
        Object.assign(realm.lands[4], { known: false, owner: 3, faith: 15 });
        const belief = totals(realm).belief;
        const knows = realm.lands.filter((l) => l.known).length;
        const hidden = realm.lands[3].name;
        await page.addInitScript(
          (saved) =>
            localStorage.setItem("little-god-v1", JSON.stringify(saved)),
          town,
        );
        await page.goto(baseURL);
        await expect(page.locator("#resume")).toBeEnabled({ timeout: 45000 });
        await page.evaluate(() => {
          document.querySelector("#resume").click();
          document.querySelector("#pause").click();
        });
        await page.locator("#archipel").tap();
        await page.locator("#report").tap();
        const panel = page.locator("#info");
        await expect(
          panel.getByRole("heading", { name: "Chemins de victoire" }),
        ).toBeVisible();
        const paths = panel.getByRole("list", {
          name: "Progression des victoires",
        });
        await expect(paths.getByRole("listitem")).toHaveCount(5);
        await expect(
          paths.getByText("2 / 8 îles du royaume", { exact: true }),
        ).toBeVisible();
        await expect(
          paths.getByText(
            `Influence ${belief} / 80 % · ${knows} / 6 îles connues`,
            { exact: true },
          ),
        ).toBeVisible();
        await expect(
          paths.getByText(
            "Les îles peuplées pèsent plus. La ferveur ne compte pas.",
            { exact: true },
          ),
        ).toBeVisible();
        await expect(
          paths.getByText("1 divinité alliée", { exact: true }),
        ).toBeVisible();
        await expect(
          paths.getByText("1 / 5 routes · 83 / 360 or livré", { exact: true }),
        ).toBeVisible();
        await expect(
          paths.getByText("Rang 7 / 10 · 2 / 10 miracles", { exact: true }),
        ).toBeVisible();
        await expect(panel).not.toContainText(hidden);
        expect(
          await paths.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
        ).toBe(true);
        await panel.screenshot({
          path: testInfo.outputPath("rapport-victoire.png"),
        });
        const bounds = await panel.boundingBox();
        const cdp = await page.context().newCDPSession(page);
        const point = {
          x: Math.floor(bounds.x + bounds.width / 2),
          y: Math.floor(bounds.y + bounds.height - 24),
        };
        await cdp.send("Input.dispatchTouchEvent", {
          type: "touchStart",
          touchPoints: [point],
        });
        for (let dy = 20; dy <= 140; dy += 20) {
          await cdp.send("Input.dispatchTouchEvent", {
            type: "touchMove",
            touchPoints: [{ x: point.x, y: point.y - dy }],
          });
        }
        await cdp.send("Input.dispatchTouchEvent", {
          type: "touchEnd",
          touchPoints: [],
        });
        await expect
          .poll(() => panel.evaluate((el) => el.scrollTop))
          .toBeGreaterThan(40);
        await panel.screenshot({
          path: testInfo.outputPath("rapport-defilement.png"),
        });
        await page.locator("#report").tap();
        await expect(
          panel.getByRole("heading", { name: "Chemins de victoire" }),
        ).toHaveCount(0);
      } finally {
        await page.close();
      }
    },
  );
}
