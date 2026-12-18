import { expect, test } from "@playwright/test";
import { create, populate } from "../src/sim.ts";
import { advance, order, realm } from "../src/realm.ts";
for (const [view, w, h] of [
  ["portrait", 320, 568],
  ["paysage", 667, 375],
]) {
  test(
    "Reçu d’une vraie caisse à quai sans quitter l’archipel " + view,
    async ({ browser, baseURL }, info) => {
      const state = create(42);
      Object.assign(state, {
        level: 4,
        wood: 59,
        stone: 40,
        food: 100,
        event: 99999,
        birth: 99999,
      });
      populate(state, 14);
      for (const p of state.people) {
        p.wait = 9999;
        p.hunger = 0;
      }
      const r = realm(state);
      r.next = 999999;
      const port = r.lands.find((l) => l.kind === 2);
      expect(order(state, port.id, "settle")).toMatch(/Fonder/);
      while (r.time < 190) advance(state);
      expect(port.owner).toBe(0);
      expect(port.route).toBe(false);
      const page = await browser.newPage({
        viewport: { width: w, height: h },
        hasTouch: true,
      });
      try {
        await page.addInitScript((saved) => {
          localStorage.setItem("little-god-v1", JSON.stringify(saved));
          window.tradeState = () => {
            window.dispatchEvent(new Event("pagehide"));
            return JSON.parse(localStorage.getItem("little-god-v1"));
          };
          const raf = window.requestAnimationFrame.bind(window);
          window.requestAnimationFrame = (cb) =>
            raf((t) => {
              cb(t);
              if (!window.freezeAt) return;
              const state = window.tradeState();
              if (state.realm.time < window.freezeAt) return;
              window.freezeAt = 0;
              document.querySelector("#seaPause").click();
            });
        }, state);
        await page.goto(baseURL);
        await expect(page.locator("#resume")).toBeEnabled({ timeout: 45000 });
        await page.evaluate(() => {
          document.querySelector("#resume").click();
          document.querySelector("#pause").click();
        });
        const read = () => page.evaluate(() => window.tradeState());
        const freeze = async (t) => {
          await page.evaluate((n) => {
            window.freezeAt = n;
            document.querySelector("#seaPause").click();
          }, t);
          await page.waitForFunction(() => window.freezeAt === 0, null, {
            timeout: 50000,
          });
          await expect(page.locator("#seaPause")).toHaveAccessibleName(
            "Reprendre",
          );
        };
        const snap = (name) =>
          page.screenshot({
            path: info.outputPath(view + "-" + name + ".png"),
          });
        await page.locator("#archipel").tap();
        await page.locator("#land-" + port.id).tap();
        await page.locator("[data-action=route]").tap();
        await page.locator("#land-0").tap();
        const panel = page.locator("#info");
        await page.locator("#seaSpeed").tap();
        await page.locator("#seaSpeed").tap();
        await freeze(300);
        const before = await read();
        expect(before.realm.time).toBeLessThan(310);
        const fleet = before.realm.ships.find((f) => f.mission === "trade");
        expect(fleet.from).toBe(port.id);
        expect(fleet.to).toBe(0);
        await expect(panel).toContainText(
          /Miel · 16 vivres et 3 or · dans 1 s/,
        );
        await snap("avant");
        await freeze(315);
        const after = await read();
        expect(
          after.realm.ships.filter((f) => f.mission === "trade"),
        ).toHaveLength(0);
        expect(after.realm.earned - before.realm.earned).toBe(3);
        expect(after.realm.gold - before.realm.gold).toBe(3);
        expect(after.food - before.food).toBe(16);
        await snap("apres");
        const receipt = panel.getByText(
          "Caisse reçue · Miel : +16 vivres · +3 or",
          { exact: true },
        );
        await expect(receipt).toBeVisible();
        const fits = (label) =>
          label.evaluate((el) => {
            const a = el.getBoundingClientRect(),
              b = el.closest("#info").getBoundingClientRect();
            return [
              a.top >= b.top,
              a.bottom <= b.bottom,
              el.scrollWidth <= el.clientWidth,
            ];
          });
        expect(await fits(receipt)).toEqual([true, true, true]);
        await page.locator("#land-" + port.id).tap();
        const dispatched = panel.getByText(
          "Caisse livrée à Auréa : +16 vivres · +3 or",
          { exact: true },
        );
        await expect(dispatched).toBeVisible();
        expect(await fits(dispatched)).toEqual([true, true, true]);
        await snap("port-emetteur");
        const unknown = page.locator("#land-8");
        await unknown.tap();
        await expect(panel).toContainText("Terre inconnue");
        await expect(panel).not.toContainText("Caisse reçue");
        await expect(panel).not.toContainText("Miel");
        await page.locator("#land-0").tap();
        await expect(receipt).toBeVisible();
      } finally {
        await page.close();
      }
    },
  );
}
