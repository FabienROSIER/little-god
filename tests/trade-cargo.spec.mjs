import { expect, test } from "@playwright/test";
import { Color } from "three";
import { create, populate } from "../src/sim.ts";
import { advance, order, realm } from "../src/realm.ts";

for (const [label, width, height, close] of [
  ["portrait", 320, 568, false],
  ["paysage", 844, 390, true],
]) {
  test(`Un vrai fret est rendu au dépôt seulement sur la vue village active (${label})`, async ({
    browser,
    baseURL,
  }, info) => {
    const town = create(42);
    town.level = 4;
    town.wood = 59;
    town.stone = 40;
    town.food = 100;
    town.event = town.birth = 99999;
    populate(town, 14);
    town.sites.push({
      kind: "Maison",
      x: 2,
      z: 5,
      stock: 0,
      fire: 0,
      built: 0.1,
      tier: 1,
    });
    for (const p of town.people) {
      p.wait = 9999;
      p.hunger = 0;
    }
    const kingdom = realm(town);
    kingdom.next = 999999;
    const port = kingdom.lands.find((land) => land.kind === 2);
    order(town, port.id, "settle");
    while (kingdom.time < 190) advance(town);
    expect(port.owner).toBe(0);
    expect(port.route).toBe(false);
    const page = await browser.newPage({
      viewport: { width, height },
      hasTouch: true,
      reducedMotion: close ? "reduce" : "no-preference",
    });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.addInitScript(
      ({ town, paint }) => {
        if (!sessionStorage.tradeCargoFixture) {
          localStorage.setItem("little-god-v1", JSON.stringify(town));
          sessionStorage.tradeCargoFixture = "1";
        }
        // Observe the actual cargo instance painted by Three, not application state.
        window.cargoFrames = 0;
        window.cargoY = [];
        for (const fn of ["bufferData", "bufferSubData"]) {
          const base = WebGL2RenderingContext.prototype[fn];
          WebGL2RenderingContext.prototype[fn] = function (...args) {
            const array = args[fn === "bufferData" ? 1 : 2];
            if (array instanceof Float32Array && array.length === 850 * 16) {
              const start = fn === "bufferSubData" ? args[3] || 0 : 0;
              const end =
                fn === "bufferSubData" && args[4]
                  ? start + args[4]
                  : array.length;
              for (let i = start; i < end; i += 16) {
                if (
                  Math.abs(array[i + 12] - 0.88) < 1e-5 &&
                  Math.abs(array[i + 14] - 2.92) < 1e-5
                ) {
                  window.cargoY.push(array[i + 13]);
                  break;
                }
              }
            }
            if (array instanceof Float32Array && array.length === 850 * 3) {
              const start = fn === "bufferSubData" ? args[3] || 0 : 0;
              const end =
                fn === "bufferSubData" && args[4]
                  ? start + args[4]
                  : array.length;
              for (let i = start; i < end; i += 3)
                if (paint.every((k, j) => Math.abs(array[i + j] - k) < 1e-5)) {
                  window.cargoFrames++;
                  break;
                }
            }
            return base.apply(this, args);
          };
        }
        window.readTrade = () => {
          window.dispatchEvent(new Event("pagehide"));
          const save = JSON.parse(localStorage.getItem("little-god-v1"));
          return {
            tick: save.realm.time,
            routes: save.realm.ships.filter((f) => f.mission === "trade"),
            food: save.food,
            gold: save.realm.gold,
            earned: save.realm.earned,
            history: save.realm.history[0],
            log: save.log[0],
            paintFrames: window.cargoFrames,
          };
        };
        const raf = window.requestAnimationFrame.bind(window);
        window.requestAnimationFrame = (f) =>
          raf((t) => {
            f(t);
            if (!window.freezeTradeAt) return;
            const tick = window.readTrade().tick;
            const atSea = !document.querySelector("#atlas").hidden;
            const speed = document.querySelector(
              atSea ? "#seaSpeed" : "#speed",
            );
            if (tick >= window.freezeTradeAt - 9 && speed.textContent === "×4")
              speed.click();
            if (tick < window.freezeTradeAt) return;
            window.freezeTradeAt = 0;
            document.querySelector(atSea ? "#seaPause" : "#pause").click();
          });
      },
      { town, paint: new Color(0x2d6871).toArray() },
    );
    const tap = (selector) => page.locator(selector).tap();
    const read = () => page.evaluate(() => window.readTrade());
    const freezeAt = async (target) => {
      await page.evaluate((tick) => {
        window.freezeTradeAt = tick;
        document
          .querySelector(
            document.querySelector("#atlas").hidden ? "#pause" : "#seaPause",
          )
          .click();
      }, target);
      await page.waitForFunction(() => window.freezeTradeAt === 0, null, {
        timeout: 50000,
      });
    };
    const enter = async () => {
      await expect(page.locator("#resume")).toBeEnabled({ timeout: 30000 });
      // Freeze setup before any tick elapses from the deliberately old save.
      await page.evaluate(() => {
        document.querySelector("#resume").click();
        document.querySelector("#pause").click();
      });
    };
    const screenshot = (phase) =>
      page.screenshot({ path: info.outputPath(`${label}-${phase}.png`) });
    try {
      await page.goto(baseURL);
      await enter();
      await tap("#archipel");
      await tap("#land-" + port.id);
      await tap("[data-action=route]");
      await tap("#isle");
      if (close) {
        await tap("#home");
        await page.waitForTimeout(1200);
      }
      await tap("#speed");
      await tap("#speed");
      await freezeAt(305);
      const before = await read();
      expect(before.routes).toHaveLength(1);
      expect(before.routes[0]).toMatchObject({
        from: port.id,
        to: 0,
        arrival: 308,
      });
      expect(before.paintFrames).toBe(0);
      await screenshot("avant");
      await freezeAt(314);
      const after = await read();
      expect(after.routes).toHaveLength(0);
      expect(after.food - before.food).toBe(16);
      expect(after.gold - before.gold).toBe(3);
      expect(after.earned - before.earned).toBe(3);
      expect(after.history).toBe(before.history);
      expect(after.log).toBe(before.log);
      expect(after.paintFrames).toBeGreaterThan(0);
      const badge = page.getByRole("status", { name: "Réception commerciale" });
      await expect(badge).toHaveText(/Fret · Miel.*\+16 vivres · \+3 or/);
      if (close) {
        const heights = await page.evaluate(() => window.cargoY);
        expect(heights.length).toBeGreaterThan(1);
        expect(Math.max(...heights) - Math.min(...heights)).toBeLessThan(1e-5);
      }
      const area = await badge.boundingBox();
      // This scene has room on the right, where the badge leaves the villagers visible.
      expect(area.x).toBeGreaterThan(width / 2);
      expect(area.x + area.width).toBeLessThan(width - 4);
      expect(area.y).toBeGreaterThan(100);
      expect(area.y + area.height).toBeLessThan(height - 90);
      expect(
        await badge.evaluate((node) => {
          const { x, y, width, height } = node.getBoundingClientRect();
          return document.elementFromPoint(x + width / 2, y + height / 2)
            ?.tagName;
        }),
      ).toBe("CANVAS");
      await screenshot("recu");
      if (close) {
        // Force a hide/show event without giving the page a render in between.
        const last = await page.evaluate(() => {
          Object.defineProperty(document, "hidden", {
            configurable: true,
            value: true,
          });
          document.dispatchEvent(new Event("visibilitychange"));
          delete document.hidden;
          document.dispatchEvent(new Event("visibilitychange"));
          return window.cargoFrames;
        });
        await expect(badge).toBeHidden();
        await page.waitForTimeout(160);
        expect((await read()).paintFrames).toBe(last);
      }

      // Going to the map and back must clear an already visible cargo.
      await tap("#archipel");
      const previous = (await read()).paintFrames;
      await tap("#isle");
      await expect(badge).toBeHidden();
      await page.waitForTimeout(160);
      expect((await read()).paintFrames).toBe(previous);

      if (!close) {
        // Credit a second, genuinely recurring voyage during an Atlas visit.
        await tap("#archipel");
        await tap("#seaSpeed");
        await tap("#seaSpeed");
        await freezeAt(513);
        const away = await read();
        expect(away.earned - after.earned).toBe(3);
        expect(away.paintFrames).toBe(previous);
        await tap("#isle");
        await page.waitForTimeout(160);
        expect((await read()).paintFrames).toBe(previous);
      }
      const saved = await read();
      await page.reload();
      await enter();
      await expect(badge).toBeHidden();
      expect(await read()).toMatchObject({
        paintFrames: 0,
        food: saved.food,
        gold: saved.gold,
        earned: saved.earned,
      });
      expect(errors).toEqual([]);
    } finally {
      await page.close();
    }
  });
}
