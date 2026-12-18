import { test, expect } from "@playwright/test";
import { approachRoute } from "./fixtures/route-threat.mjs";

async function coords(el) {
  return el.evaluate((e) => {
    const r = e.getBoundingClientRect(),
      p = document.querySelector("#info"),
      b = p.getBoundingClientRect();
    const x = r.left + r.width / 2,
      y = r.top + r.height / 2;
    return {
      x,
      y,
      top: r.top,
      bottom: r.bottom,
      scroll: p.scrollTop,
      inPanel:
        r.top >= b.top &&
        r.bottom <= b.bottom &&
        r.left >= b.left &&
        r.right <= b.right,
      panel: [b.top, b.bottom],
      hit: e.contains(document.elementFromPoint(x, y)),
    };
  });
}
async function swipe(page, cdp, box) {
  const x = 150,
    y = box.panel[1] - 24,
    step = Math.min(19, (box.panel[1] - box.panel[0] - 40) / 6);
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x, y }],
  });
  for (let i = 1; i <= 5; i++) {
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x, y: y - step * i }],
    });
    await page.waitForTimeout(22);
  }
  // Stop the finger before lifting it: this is a reading drag, not a fling.
  await page.waitForTimeout(180);
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await page.waitForTimeout(95);
}

test("à 320, la caisse et le risque sont avant le vrai bouton de route sous raid", async ({
  browser,
  baseURL,
}, info) => {
  for (const seed of [36, 5]) {
    const { s, port, safe } = approachRoute(seed);
    const page = await browser.newPage({
      viewport: { width: 320, height: 568 },
      hasTouch: true,
      isMobile: true,
    });
    const cdp = await page.context().newCDPSession(page),
      errs = [];
    page.on("pageerror", (error) => errs.push(String(error)));
    const read = () =>
      page.evaluate(() => JSON.parse(localStorage.getItem("little-god-v1")));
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
      const font = seed === 36 ? "DejaVu Sans" : "Noto Sans";
      await page.addStyleTag({
        content:
          'body,button {font-family:"' + font + '",sans-serif!important}',
      });
      await page.locator("#archipel").tap();
      const p = page.locator("#info"),
        link = p.locator("[data-action=route]"),
        note = p.locator("[data-route-opening]");
      if (safe) {
        await page.locator("#land-" + safe.id).tap();
        await expect(p.locator("h2")).toHaveText("Azur");
        await expect(p).toContainText(/Caisse possible : 8 or/);
        await expect(note).toHaveCount(0);
      }
      await page.locator("#land-" + port.id).tap();
      await expect(p.locator("h2")).toHaveText(port.name);
      await expect(link).toBeEnabled();
      await expect(note).toHaveCount(1);
      await expect(link).toContainText("14 bois · 8 or");
      expect(
        await link.evaluate((b) =>
          b.previousElementSibling.matches("[data-route-opening]"),
        ),
      ).toBe(true);
      if (seed === 36) {
        await expect(note).toContainText(/Caisse : 12 bois et 3 or/);
        await expect(note).toContainText(/Route exposée au raid/);
      } else {
        await expect(note).not.toContainText(/Route exposée/);
      }
      const beforeDrag = await read();
      const start = await coords(link);
      let view = start,
        advice = await coords(note),
        gestures = 0;
      for (
        let i = 0;
        i < 5 && (!view.inPanel || !view.hit || !advice.inPanel);
        i++
      ) {
        await swipe(page, cdp, view);
        gestures++;
        view = await coords(link);
        advice = await coords(note);
      }
      console.log(
        "ROUTE",
        JSON.stringify({ seed, start, view, advice, gestures }),
      );
      expect(gestures).toBeLessThanOrEqual(2);
      expect(view.inPanel && view.hit && advice.inPanel).toBe(true);
      expect(view.panel[1] - view.bottom).toBeGreaterThanOrEqual(8);
      const old = await read();
      expect(old).toEqual(beforeDrag);
      await page.screenshot({
        path: info.outputPath(
          seed === 36
            ? "route-avant-paiement-320.png"
            : "route-raid-repousse-320.png",
        ),
      });
      await page.touchscreen.tap(view.x, view.y);
      const next = await read();
      expect(next.wood).toBe(old.wood - 14);
      expect(next.realm.gold).toBe(old.realm.gold - 8);
      expect(next.realm.lands[port.id].route).toBe(true);
      expect(next.realm.ships).toEqual(old.realm.ships);
      expect(next.realm.pacts).toEqual(old.realm.pacts);
      await expect(note).toHaveCount(0);
      expect(errs).toEqual([]);
    } finally {
      await page.close();
    }
  }
});
