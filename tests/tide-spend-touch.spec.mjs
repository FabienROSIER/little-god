import { expect, test } from "@playwright/test";
import { advance, order, realm } from "../src/realm.ts";
import { create, tick } from "../src/sim.ts";

// A real seed progressed to rank 6 by founding Miel, without setting a rank or granting fervor.
const town = create(42);
for (let i = 0; i < 32000 && town.level < 5; i++) tick(town);
const r = realm(town);
order(town, 1, "settle");
while (r.ships.some((ship) => ship.mission === "colonize")) advance(town);
const shipTo = (state, id) =>
  state.realm.ships.find(
    (ship) => ship.to === id && ship.mission === "explore",
  );

const tideLabel = "Marées · accélère tes prochains départs";

async function touchPanel(page, button, onReach) {
  const cdp = await page.context().newCDPSession(page);
  try {
    for (let i = 0; i < 7; i++) {
      const area = await button.evaluate((target) => {
        const { x, y, width, height } = target.getBoundingClientRect();
        const cx = x + width / 2;
        const cy = y + height / 2;
        const box = target.closest("#info").getBoundingClientRect();
        return {
          x: cx,
          y: cy,
          reached:
            document.elementFromPoint(cx, cy)?.closest("button") === target &&
            y >= box.top &&
            y + height <= box.bottom,
          panel: {
            x: box.x,
            width: box.width,
            top: box.top,
            bottom: box.bottom,
          },
        };
      });
      if (area.reached) {
        if (onReach) await onReach();
        await page.touchscreen.tap(area.x, area.y);
        return;
      }
      const { x, width, top, bottom } = area.panel;
      const direction = area.y > (top + bottom) / 2 ? 1 : -1;
      const start = direction > 0 ? bottom - 16 : top + 16;
      const step =
        Math.min(
          bottom - top - 32,
          Math.max(30, Math.abs(area.y - (top + bottom) / 2)),
        ) / 7;
      const point = { x: Math.round(x + width / 2), y: Math.round(start) };
      // A fling can move a different purchase under the old coordinates.
      // Let the browser finish the real scroll before measuring the next hit.
      await page.locator("#info").evaluate((panel) => {
        globalThis.__tideScrollFinished = false;
        panel.addEventListener(
          "scrollend",
          () => { globalThis.__tideScrollFinished = true; },
          { once: true },
        );
      });
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: [point],
      });
      for (let n = 1; n <= 7; n++)
        await cdp.send("Input.dispatchTouchEvent", {
          type: "touchMove",
          touchPoints: [
            { x: point.x, y: Math.round(start - direction * step * n) },
          ],
        });
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchEnd",
        touchPoints: [],
      });
      await page.waitForFunction(
        () => globalThis.__tideScrollFinished, null, { timeout: 5000 },
      );
    }
    throw new Error(
      "Action non touchable après défilement natif : " +
        (await button.textContent()),
    );
  } finally {
    await cdp.detach();
  }
}

for (const [label, width, height] of [
  ["portrait", 320, 568],
  ["paysage", 667, 375],
]) {
  test(
    "Dépenser de la ferveur pour la marée avec un bateau en mer (" +
      label +
      ")",
    async ({ browser, baseURL }, testInfo) => {
      expect(r.rank).toBe(6);
      expect(r.ships).toHaveLength(0);
      const page = await browser.newPage({
        viewport: { width, height },
        hasTouch: true,
        isMobile: true,
      });
      try {
        await page.addInitScript(
          (saved) =>
            localStorage.setItem("little-god-v1", JSON.stringify(saved)),
          town,
        );
        await page.goto(baseURL);
        const resume = page.locator("#resume");
        await resume.tap();
        await page.locator("#pause").tap();
        await expect(page.locator("#pause")).toHaveAccessibleName("Reprendre");
        await page.locator("#archipel").tap();
        const island = (id) => page.locator("#land-" + id);
        const action = (id) => page.locator('[data-action="' + id + '"]');
        const read = () =>
          page.evaluate(() =>
            JSON.parse(localStorage.getItem("little-god-v1")),
          );
        const capture = (name) =>
          page.screenshot({
            path: testInfo.outputPath(name + "-" + label + ".png"),
          });

        await island(2).tap();
        await touchPanel(page, action("explore"));
        await expect(island(2)).toHaveAttribute("data-eta", /En mer/);
        const before = await read();
        const previous = shipTo(before, 2);
        const previousETA = await island(2).getAttribute("data-eta");
        expect(previous.to).toBe(2);

        await island(0).tap();
        const tide = action("tide");
        await expect(tide).toBeEnabled();
        await expect(tide).toContainText(tideLabel);
        await touchPanel(page, tide, async () => {
          expect(
            await tide.evaluate(
              (node) => node.scrollWidth <= node.clientWidth + 1,
            ),
          ).toBe(true);
          await capture("maree-avant");
        });
        const cast = await read();
        const dispatch = page.locator("#dispatch");
        await expect(dispatch).toContainText(tideLabel);
        expect(
          await dispatch.evaluate(
            (node) => node.scrollWidth <= node.clientWidth + 1,
          ),
        ).toBe(true);
        await expect(page.locator("#info")).toContainText("Marées · 90 s");
        await expect(island(2)).toHaveAttribute("data-eta", previousETA);
        expect(cast.realm.time).toBe(before.realm.time);
        expect(shipTo(cast, 2)).toEqual(previous);
        expect(before.glory - cast.glory).toBeCloseTo(30);
        expect(before.energy - cast.energy).toBeCloseTo(35);
        await capture("maree-depensee");

        const control = structuredClone(before);
        order(control, 8, "explore");
        const slow = shipTo(control, 8);
        await island(8).tap();
        await touchPanel(page, action("explore"));
        const both = await read();
        const fast = shipTo(both, 8);
        expect(slow.start).toBe(fast.start);
        expect(fast.arrival - fast.start).toBe(
          Math.floor((slow.arrival - slow.start) / 2),
        );
        expect(shipTo(both, 2)).toEqual(previous);
        await expect(island(2)).toHaveAttribute("data-eta", previousETA);
        await capture("nouveau-depart");
      } finally {
        await page.close();
      }
    },
  );
}
