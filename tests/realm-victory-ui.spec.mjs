import { expect, test } from "@playwright/test";
import { advance, generate, totals } from "../src/realm.ts";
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
        const report = page.locator("#report");
        const button = await report.boundingBox();
        const start = {
          x: button.x + button.width / 2,
          y: button.y + button.height / 2,
        };
        // Ending a drag on the button is not a tap.
        await cdp.send("Input.dispatchTouchEvent", {
          type: "touchStart",
          touchPoints: [start],
        });
        await cdp.send("Input.dispatchTouchEvent", {
          type: "touchMove",
          touchPoints: [{ x: start.x + 24, y: start.y }],
        });
        await cdp.send("Input.dispatchTouchEvent", {
          type: "touchEnd",
          touchPoints: [],
        });
        const heading = panel.getByRole("heading", {
          name: "Chemins de victoire",
        });
        await expect(heading).toHaveCount(0);
        await report.press("Enter");
        await expect(heading).toBeVisible();
        await report.click();
        await expect(heading).toHaveCount(0);
      } finally {
        await page.close();
      }
    },
  );
}

test("Le rapport sépare le titre acquis de la situation actuelle", async ({
  browser,
  baseURL,
}, info) => {
  const town = create(42);
  Object.assign(town, { level: 5, event: 99999, birth: 99999 });
  town.realm = generate(42);
  const realm = town.realm;
  Object.assign(realm, { time: 9, next: 99999, earned: 480, rituals: 12 });
  for (const land of realm.lands) {
    Object.assign(land, {
      owner: 0,
      known: true,
      faith: 100,
      route: land.id > 0,
    });
  }
  advance(town);
  expect(realm.victories).toEqual([
    "Territoire",
    "Foi",
    "Commerce",
    "Divinité",
  ]);
  for (const lost of [false, true]) {
    const saved = structuredClone(town);
    if (lost)
      for (const land of saved.realm.lands.slice(2))
        Object.assign(land, { owner: 1, faith: 10, route: false });
    const page = await browser.newPage({
      viewport: { width: 320, height: 568 },
      hasTouch: true,
      isMobile: true,
    });
    try {
      await page.addInitScript(
        (initial) =>
          localStorage.setItem("little-god-v1", JSON.stringify(initial)),
        saved,
      );
      await page.goto(baseURL);
      await page.locator("#resume").tap();
      await page.locator("#pause").tap();
      await page.locator("#archipel").tap();
      await page.locator("#report").tap();
      const p = page.locator("#info");
      await expect(
        p.getByRole("heading", { name: /Victoire.*Territoire/ }),
      ).toBeVisible();
      const paths = p.getByRole("list", { name: "Progression des victoires" });
      await paths.locator("li").first().scrollIntoViewIfNeeded();
      await page.screenshot({
        path: info.outputPath(
          lost ? "victoire-apres-perte.png" : "victoire-9-sur-9.png",
        ),
      });
      await p.evaluate((el) => {
        el.scrollTop = el.querySelector(".victory-paths").offsetTop;
      });
      await page.screenshot({
        path: info.outputPath(
          lost ? "titres-apres-perte.png" : "titres-9-sur-9.png",
        ),
      });
      const line = (name) =>
        paths.getByRole("listitem").filter({ hasText: new RegExp("^" + name) });
      await expect.soft(line("Territoire")).toContainText("Titre acquis");
      await expect
        .soft(line("Territoire"))
        .toContainText(
          "Aujourd’hui · " + (lost ? "2" : "9") + " îles contrôlées",
        );
      await expect.soft(line("Foi")).toContainText("Titre acquis");
      await expect
        .soft(line("Foi"))
        .toContainText(
          "Influence " + totals(saved.realm).belief + " % · 9 îles connues",
        );
      await expect.soft(line("Commerce")).toContainText("Titre acquis");
      await expect
        .soft(line("Commerce"))
        .toContainText(
          (lost ? "1 route active" : "8 routes actives") + " · 480 or livré",
        );
      await expect
        .soft(line("Divinité"))
        .toContainText("Rang 10 · 12 miracles");
      for (const name of ["Territoire", "Foi", "Commerce", "Divinité"])
        await expect.soft(line(name)).not.toContainText(" / ");
      await expect.soft(line("Diplomatie")).not.toContainText("Titre acquis");
      await expect
        .soft(line("Diplomatie"))
        .toContainText("Fais alliance avec tous tes rivaux, au moins deux.");
      expect(
        await paths.evaluate((e) => e.scrollWidth <= e.clientWidth + 1),
      ).toBe(true);
    } finally {
      await page.close();
    }
  }
});
