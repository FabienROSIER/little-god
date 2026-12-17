import { test, expect } from "@playwright/test";
import { create, tick } from "../src/sim.ts";
import { advance, realm } from "../src/realm.ts";

function ruinedSettlement() {
  const s = create(42);
  Object.assign(s, { food: 0, dry: 220, event: 99999, birth: 99999, level: 4 });
  for (const p of s.people) Object.assign(p, { hunger: 109.5, wait: 10000 });
  realm(s);
  for (let i = 0; i < 10; i++) {
    tick(s);
    advance(s);
  }
  expect(s.people).toHaveLength(0);
  expect(s.log.every((m) => m.endsWith("a disparu."))).toBe(true);
  Object.assign(s, { food: 16, energy: 55 });
  return s;
}

test("Le village vide paie une fois, reprend le même compte à rebours et accueille quatre habitants", async ({
  browser,
  baseURL,
}, testInfo) => {
  const page = await browser.newPage({
    viewport: { width: 320, height: 568 },
    hasTouch: true,
    isMobile: true,
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const s = ruinedSettlement();
  const snapshot = () =>
    page.evaluate(() => JSON.parse(localStorage.getItem("little-god-v1")));
  try {
    await page.addInitScript((save) => {
      const key = "little-god-v1";
      if (!localStorage.getItem(key))
        localStorage.setItem(key, JSON.stringify(save));
      let booked = JSON.parse(localStorage.getItem(key)).resettlementAt;
      let credited = false;
      const store = Storage.prototype.setItem;
      Storage.prototype.setItem = function (k, value) {
        store.call(this, k, value);
        if (this !== localStorage || k !== key) return;
        const city = JSON.parse(value);
        if (city.resettlementAt !== undefined) booked = city.resettlementAt;
        else if (
          booked !== undefined &&
          city.t >= booked &&
          city.people.length === 4
        ) {
          booked = undefined;
          credited = true;
        }
      };
      const frame = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = (draw) =>
        frame((t) => {
          draw(t);
          if (!credited) return;
          credited = false;
          window.arrivalHud = {
            count: document.querySelector("#stats button:first-child b")
              .textContent,
            hint: document.querySelector("#hint").textContent,
          };
        });
    }, s);
    await page.goto(baseURL);
    await page.getByRole("button", { name: "Continuer", exact: true }).tap();
    const hint = page.locator("#hint");
    await expect(hint).toHaveText("Accueillir 4 arrivants · 8 vivres · 12 s");
    await hint.tap();
    await expect(hint).toContainText("Arrivée de 4 habitants");
    const paid = await snapshot();
    expect([
      paid.food,
      paid.resettlementAt - paid.t,
      paid.people.length,
    ]).toEqual([8, 120, 0]);
    await page.locator("#pause").tap();
    await expect(hint).toHaveText("Temps suspendu · reprendre");
    await page.evaluate(() => dispatchEvent(new Event("pagehide")));
    const stopped = await snapshot();
    await page.waitForTimeout(600);
    await page.evaluate(() => dispatchEvent(new Event("pagehide")));
    expect((await snapshot()).t).toBe(stopped.t);
    await page.reload();
    await page.getByRole("button", { name: "Continuer", exact: true }).tap();
    await expect(hint).toContainText("Arrivée de 4 habitants");
    await testInfo.attach("arrivée-reprise", {
      body: await page.screenshot(),
      contentType: "image/png",
    });
    expect((await snapshot()).resettlementAt).toBe(paid.resettlementAt);
    await expect
      .poll(async () => (await snapshot()).people.length, { timeout: 35000 })
      .toBe(4);
    const arrived = await snapshot();
    expect([arrived.t, arrived.food, arrived.resettlementAt]).toEqual([
      paid.resettlementAt,
      8,
      undefined,
    ]);
    expect(arrived.realm.lands.map(({ owner }) => owner)).toEqual(
      s.realm.lands.map(({ owner }) => owner),
    );
    expect(arrived.log).toContain("Quatre arrivants au village");
    expect(await page.evaluate(() => window.arrivalHud)).toEqual({
      count: "4",
      hint: "Quatre arrivants au village",
    });
    expect(errors).toEqual([]);
  } finally {
    await page.close();
  }
});
