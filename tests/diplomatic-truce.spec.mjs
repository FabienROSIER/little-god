import { test, expect } from "@playwright/test";
import { lastKnownPortCampaign } from "./fixtures/last-port.mjs";

test("le dernier port révélé peut être protégé d’un tap depuis le rapport à 320 px", async ({
  browser,
  baseURL,
}) => {
  const town = lastKnownPortCampaign();
  const threatened = town.realm.ships.find((f) => f.mission === "raid");
  const page = await browser.newPage({
    viewport: { width: 320, height: 568 },
    hasTouch: true,
    isMobile: true,
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  try {
    await page.addInitScript(
      (s) => localStorage.setItem("little-god-v1", JSON.stringify(s)),
      town,
    );
    await page.goto(baseURL);
    await expect(page.locator("#resume")).toBeEnabled({ timeout: 45000 });
    await page.evaluate(() => {
      document.querySelector("#resume").click();
      document.querySelector("#pause").click();
    });
    await page.locator("#archipel").tap();
    await page.locator("#land-1").tap();
    await expect(page.locator("#info h2")).toHaveText("Miel");
    await page.locator("#report").tap();
    const panel = page.locator("#info");
    const tip = panel.locator(".diplomatic-truce");
    await expect(
      panel.getByRole("heading", { name: "Chemins de victoire" }),
    ).toBeVisible();
    if (!(await tip.count()))
      await page.screenshot({
        path: "captures/treve-rapport-avant-320.png",
        animations: "disabled",
      });
    await expect(tip).toContainText(/Sylve.*dernier port d’Umbra/);
    await expect(tip).toContainText(/arrête ce raid.*aussi tes offensives/);
    const button = tip.getByRole("button", {
      name: /Trêve générale.*55 énergie.*30 ferveur/,
    });
    await expect(button).toBeEnabled();
    const hit = await button.evaluate((el) => {
      const panel = el.closest("#info"),
        frame = panel.getBoundingClientRect();
      const b = el.getBoundingClientRect(),
        x = b.left + b.width / 2,
        y = b.top + b.height / 2;
      return {
        x,
        y,
        visible:
          panel.scrollTop === 0 &&
          b.top >= frame.top &&
          b.bottom <= frame.bottom &&
          el.contains(document.elementFromPoint(x, y)),
      };
    });
    expect(hit.visible).toBe(true);
    await page.screenshot({
      path: "captures/treve-rapport-320.png",
      animations: "disabled",
    });
    const persisted = () =>
      page.evaluate(() => JSON.parse(localStorage.getItem("little-god-v1")));
    const before = await persisted();
    await page.touchscreen.tap(hit.x, hit.y);
    await expect(tip).toHaveCount(0);
    await expect(
      panel.getByRole("heading", { name: "Chemins de victoire" }),
    ).toBeVisible();
    const after = await persisted();
    expect(after.energy).toBe(before.energy - 55);
    expect(after.glory).toBe(before.glory - 30);
    expect(after.realm.peace).toBe(before.realm.time + 900);
    expect(after.realm.ships.some((f) => f.mission === "raid")).toBe(false);
    expect(after.realm.lands[threatened.to].owner).toBe(
      town.realm.lands[threatened.to].owner,
    );
    expect(after.realm.victories).not.toContain("Diplomatie");
    await page.screenshot({
      path: "captures/treve-rapport-apres-320.png",
      animations: "disabled",
    });
    expect(errors).toEqual([]);
  } finally {
    await page.close();
  }
});

test("aucun conseil ne nomme le dernier port encore caché", async ({
  browser,
  baseURL,
}) => {
  const town = lastKnownPortCampaign();
  const target =
    town.realm.lands[town.realm.ships.find((f) => f.mission === "raid").to];
  target.known = false;
  const page = await browser.newPage({
    viewport: { width: 320, height: 568 },
    hasTouch: true,
    isMobile: true,
  });
  try {
    await page.addInitScript(
      (s) => localStorage.setItem("little-god-v1", JSON.stringify(s)),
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
    await expect(page.locator("#info .diplomatic-truce")).toHaveCount(0);
    await expect(page.locator("#info")).not.toContainText(target.name);
    await page.screenshot({
      path: "captures/treve-rapport-brume-320.png",
      animations: "disabled",
    });
  } finally {
    await page.close();
  }
});
