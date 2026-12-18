import { test, expect } from "@playwright/test";
import { lastKnownPortCampaign } from "./fixtures/last-port.mjs";

test("la vraie confirmation offre un retour sans effet, puis un départ au doigt", async ({
  browser,
  baseURL,
}, info) => {
  const town = lastKnownPortCampaign(),
    id = 5;
  const page = await browser.newPage({
    viewport: { width: 320, height: 568 },
    hasTouch: true,
    isMobile: true,
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  const read = () =>
    page.evaluate(() => JSON.parse(localStorage.getItem("little-god-v1")));
  await page.addInitScript(
    (saved) => localStorage.setItem("little-god-v1", JSON.stringify(saved)),
    town,
  );
  await page.goto(baseURL);
  await expect(page.locator("#resume")).toBeEnabled({ timeout: 45000 });
  await page.evaluate(() => {
    document.querySelector("#resume").click();
    document.querySelector("#pause").click();
  });
  await page.locator("#archipel").tap();
  await page.locator("#land-" + id).tap();
  const attack = page.locator('#info [data-action="attack"]'),
    modal = page.getByRole("dialog");
  const baseline = await read();
  await attack.tap();
  await expect(modal).toContainText(
    /Départ : guerre ouverte, influence −15 ici/,
  );
  await expect(modal).toContainText(/Victoire : les rivaux se fortifient/);
  const back = modal.getByRole("button", { name: "Retour" }),
    yes = modal.getByRole("button", { name: "Confirmer" });
  const coords = await modal.evaluate((d) => {
    const a = d.querySelector("article");
    const box = (b) => {
      let r = b.getBoundingClientRect();
      return [r.left, r.top, r.right, r.bottom];
    };
    return {
      modal: box(d),
      article: box(a),
      back: box(d.querySelector("#close")),
      yes: box(a.querySelector("button")),
      y: [a.scrollTop, d.scrollTop],
      viewport: [innerWidth, innerHeight],
    };
  });
  const atCenter = async (target) =>
    target.evaluate((button) => {
      const rect = button.getBoundingClientRect();
      const x = rect.x + rect.width / 2;
      const y = rect.y + rect.height / 2;
      return { x, y, hit: button.contains(document.elementFromPoint(x, y)) };
    });
  const within = ([x0, y0, x1, y1], [l, t, r, b]) =>
    x0 >= l && y0 >= t && x1 <= r && y1 <= b;
  expect(coords.y).toEqual([0, 0]);
  expect(within(coords.back, coords.modal)).toBe(true);
  expect(within(coords.yes, coords.article)).toBe(true);
  await page.screenshot({ path: info.outputPath("offensive-320.png") });
  const cancel = await atCenter(back);
  expect(cancel.hit).toBe(true);
  await page.touchscreen.tap(cancel.x, cancel.y);
  expect(await read()).toEqual(baseline);
  await attack.tap();
  const confirm = await atCenter(yes);
  expect(confirm.hit).toBe(true);
  await page.touchscreen.tap(confirm.x, confirm.y);
  const after = await read();
  expect(after.realm.war).toBe(true);
  expect(after.realm.lands[id].faith).toBe(baseline.realm.lands[id].faith - 15);
  expect(after.realm.lands[7].faith).toBe(baseline.realm.lands[7].faith - 5);
  expect(after.wood).toBe(baseline.wood - 20);
  expect(after.food).toBe(baseline.food - 26);
  expect(after.realm.gold).toBe(baseline.realm.gold - 8);
  expect(
    after.realm.ships.some(
      (f) => f.mission === "attack" && f.god === 0 && f.to === id,
    ),
  ).toBe(true);
  expect(errors).toEqual([]);
  await page.close();
});
