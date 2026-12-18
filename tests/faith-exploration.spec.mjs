import { test, expect } from "@playwright/test";
import { cast, create, request, tick, chooseVillagePlan } from "../src/sim.ts";
import { advance, realm, orders } from "../src/realm.ts";

function earlyColony() {
  const town = create(1);
  const action = (id, key) =>
    orders(town, id).find((o) => o.id === key && !o.reason);
  for (let i = 0; i < 10000; i++) {
    if (i === 50) cast(town, 1, { x: 2, z: 0 });
    if (i === 180) chooseVillagePlan(town, "harbor");
    if (town.level >= 4) {
      const r = realm(town);
      if (!r.lands[2].known && !r.ships.some((f) => f.mission === "explore"))
        action(2, "explore")?.execute();
      if ([1, 2].every((id) => action(id, "settle")))
        action(2, "settle")?.execute();
      if (r.lands[2].owner === 0) {
        action(2, "route")?.execute();
        return town;
      }
    }
    const wish = request(town);
    if (wish && (wish.i === 0 || wish.i === 2))
      cast(town, wish.i, wish.target ?? { x: 0, z: 0 });
    tick(town);
    advance(town);
  }
  throw Error("Première route absente");
}

test("Foi ouvre la fiche d’une brume sans agir, puis le compteur progresse seulement après l’arrivée", async ({
  browser,
  baseURL,
}, info) => {
  const saved = earlyColony();
  expect(saved.realm.lands.filter((l) => l.known)).toHaveLength(5);
  const select = saved.realm.lands
    .filter((l) => !l.known)
    .sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0];
  expect(select.id).toBe(6);
  for (const [width, height, font] of [
    [320, 568, "DejaVu Sans"],
    [667, 375, "Noto Sans"],
  ]) {
    const page = await browser.newPage({
      viewport: { width, height },
      hasTouch: true,
      isMobile: true,
    });
    const errors = [];
    page.on("pageerror", (error) => errors.push(String(error)));
    const read = () =>
      page.evaluate(() => JSON.parse(localStorage.getItem("little-god-v1")));
    try {
      await page.addInitScript(
        (s) => localStorage.setItem("little-god-v1", JSON.stringify(s)),
        saved,
      );
      await page.goto(baseURL);
      await expect(page.locator("#resume")).toBeEnabled({ timeout: 45000 });
      await page.evaluate(() => {
        document.querySelector("#resume").click();
        document.querySelector("#pause").click();
      });
      await page.addStyleTag({
        content:
          'body,button {font-family:"' + font + '",sans-serif!important}',
      });
      await page.locator("#archipel").tap();
      await page.locator("#report").tap();
      const faith = page
        .locator("#info .victory-paths li")
        .filter({ has: page.getByText("Foi", { exact: true }) });
      const cta = faith.getByRole("button", {
        name: "Repérer une terre inconnue",
      });
      await expect(faith).toContainText(/5 \/ 6 îles connues/);
      expect(await cta.count()).toBe(1);
      const atOpen = await cta.evaluate((el) => {
        const r = el.getBoundingClientRect(),
          p = document.getElementById("info");
        return {
          cta: [r.top, r.bottom],
          panel: [
            p.getBoundingClientRect().top,
            p.getBoundingClientRect().bottom,
          ],
          scroll: p.scrollTop,
        };
      });
      const before = await read();
      const panel = page.locator("#info"),
        title = panel.locator("h2"),
        ship = panel.locator('[data-action="explore"]');
      await cta.scrollIntoViewIfNeeded();
      const rect = await cta.evaluate((el) => {
        const r = el.getBoundingClientRect(),
          x = r.x + r.width / 2,
          y = r.y + r.height / 2;
        const p = document.getElementById("info").getBoundingClientRect();
        return {
          x,
          y,
          whole: r.top >= p.top && r.bottom <= p.bottom,
          hit: el.contains(document.elementFromPoint(x, y)),
        };
      });
      expect(rect.whole && rect.hit).toBe(true);
      await page.screenshot({
        path: info.outputPath("foi-rapport-" + width + ".png"),
      });
      await page.touchscreen.tap(rect.x, rect.y);
      await expect(title).toHaveText("Terre inconnue");
      await expect(panel).not.toContainText(select.name);
      await expect(page.locator("#land-" + select.id)).toHaveAttribute(
        "aria-label",
        "Explorer la brume " + select.id,
      );
      expect(await read()).toEqual(before);
      const shipRect = await ship.evaluate((el) => {
        const r = el.getBoundingClientRect(),
          p = document.getElementById("info").getBoundingClientRect();
        return {
          top: r.top,
          bottom: r.bottom,
          whole: r.top >= p.top && r.bottom <= p.bottom,
          focused: document.activeElement === el,
        };
      });
      console.log(
        "FOI",
        JSON.stringify({ width, font, atOpen, rect, shipRect }),
      );
      expect(shipRect.whole && shipRect.focused).toBe(true);
      await ship.tap();
      const underway = await read();
      expect(underway.wood).toBe(before.wood - 4);
      expect(underway.food).toBe(before.food - 4);
      expect(underway.realm.lands[select.id].known).toBe(false);
      expect(
        underway.realm.ships.some(
          (f) => f.mission === "explore" && f.to === select.id,
        ),
      ).toBe(true);
      await page.locator("#report").tap();
      await expect(faith).toContainText(/5 \/ 6 îles connues/);
      await expect(cta).toHaveCount(0);
      await page.locator("#seaSpeed").tap();
      await page.locator("#seaSpeed").tap();
      await page.locator("#seaPause").tap();
      await expect(faith).toContainText(/6 \/ 6 îles connues/, {
        timeout: 20000,
      });
      await page.locator("#seaPause").tap();
      await expect(cta).toHaveCount(0);
      await expect(faith).toContainText(/Influence 24 \/ 80/);
      expect(errors).toEqual([]);
    } finally {
      await page.close();
    }
  }
});
