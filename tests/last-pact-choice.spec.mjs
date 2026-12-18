import { test, expect } from "@playwright/test";
import { lastPactChoice } from "./fixtures/pact-fork.mjs";

test("Le dernier port présente la victoire ou le rattachement avant un tap", async ({
  browser,
  baseURL,
}) => {
  const { s, id } = lastPactChoice(36);
  const page = await browser.newPage({
    viewport: { width: 320, height: 568 },
    hasTouch: true,
    isMobile: true,
  });
  try {
    await page.addInitScript(
      (saved) => localStorage.setItem("little-god-v1", JSON.stringify(saved)),
      s,
    );
    await page.goto(baseURL);
    await expect(page.locator("#resume")).toBeEnabled({ timeout: 45000 });
    await page.evaluate(() => {
      document.querySelector("#resume").click();
      document.querySelector("#pause").click();
    });
    await page.locator("#archipel").tap();
    await page.locator("#land-" + id).tap();
    const card = page.locator("#info"),
      pact = card.locator("[data-action=pact]"),
      join = card.locator("[data-action=unite]");
    await expect(card.locator("h2")).toHaveText("Sylve");
    await expect(pact).toContainText("15 or · Victoire Diplomatie");
    await expect(join).toContainText("18 or · Dernier port de Kharos");
    const read = () =>
      page.evaluate(() => JSON.parse(localStorage.getItem("little-god-v1")));
    expect((await read()).realm.gold).toBe(s.realm.gold);
    await pact.tap();
    await expect
      .poll(async () => (await read()).realm.victories)
      .toContain("Diplomatie");
    const paid = (await read()).realm;
    expect(paid.gold).toBe(s.realm.gold - 15);
    expect(paid.lands[id].owner).toBe(s.realm.lands[id].owner);
  } finally {
    await page.close();
  }
});
