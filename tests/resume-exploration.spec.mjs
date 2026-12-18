import { expect, test } from "@playwright/test";
import { create, tick } from "../src/sim.ts";
import { generate } from "../src/realm.ts";
for (const count of [1, 2]) {
  test(
    "Reprendre au petit écran avec " + count + " exploration(s) en mer",
    async ({ browser, baseURL }, info) => {
      const town = create(2);
      while (town.level < 3) tick(town);
      const lands = generate(town.seed).lands.filter((land) => !land.known);
      const targets = lands.slice(0, count);
      const page = await browser.newPage({
        viewport: { width: 320, height: 568 },
        hasTouch: true,
        isMobile: true,
      });
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      try {
        await page.addInitScript((initial) => {
          if (!sessionStorage.seededResume) {
            localStorage.setItem("little-god-v1", JSON.stringify(initial));
            localStorage.setItem(
              "little-god-preferences-v1",
              JSON.stringify({ audio: false, quality: 1 }),
            );
            sessionStorage.seededResume = "1";
          }
          // Keep real display frames while controlling only simulation time.
          const raf = requestAnimationFrame.bind(window);
          let t = performance.now();
          window.requestAnimationFrame = (callback) =>
            raf(() => {
              if (window.sailingFrames > 0) {
                window.sailingFrames--;
                t += 200;
              }
              callback(t);
            });
        }, town);
        const read = () =>
          page.evaluate(() => {
            window.dispatchEvent(new Event("pagehide"));
            return JSON.parse(localStorage.getItem("little-god-v1"));
          });
        const openPort = async () => {
          await expect(page.locator("#resume")).toBeEnabled({ timeout: 45000 });
          await page.locator("#resume").tap();
          await page.locator("#archipel").tap();
        };
        await page.goto(baseURL);
        await openPort();
        const p = page.locator("#info");
        await expect(p.getByRole("heading", { name: "Auréa" })).toBeVisible();
        const before = await read();
        for (const target of targets) {
          const pin = page.locator("#land-" + target.id);
          await pin.tap();
          await expect(
            p.getByRole("heading", { name: "Terre inconnue" }),
          ).toBeVisible();
          await expect(p).toContainText("Envoie un navire");
          const order = p.locator('[data-action="explore"]');
          await order.tap();
          await expect(pin).toHaveAttribute("data-eta", /^En mer /);
        }
        await page.evaluate(() => {
          window.sailingFrames = 12;
        });
        await page.waitForFunction(() => window.sailingFrames === 0);
        const underway = await read();
        expect([
          before.wood - underway.wood,
          before.food - underway.food,
        ]).toEqual([4 * count, 4 * count]);
        expect(underway.realm.ships).toHaveLength(count);
        for (const fleet of underway.realm.ships) {
          expect(fleet.mission).toBe("explore");
          expect(fleet.start).toBeLessThan(underway.realm.time);
          expect(fleet.arrival).toBeGreaterThan(underway.realm.time);
        }
        await page.reload();
        await openPort();
        const capture = info.outputPath(count + "-voyage-reprise.png");
        await page.screenshot({ path: capture });
        const heading = p.locator("h2");
        if (count === 1) {
          const target = targets[0];
          await expect(heading).toHaveText("Terre inconnue");
          const pin = page.locator("#land-" + target.id);
          await expect(pin).toHaveAttribute("aria-pressed", "true");
          await expect(pin).toHaveAttribute("data-eta", /^En mer /);
          await expect(pin).not.toHaveAttribute(
            "aria-label",
            new RegExp(target.name),
          );
          await expect(p).not.toContainText(target.name);
          await expect(p.locator('[data-action="explore"]')).toBeDisabled();
          await expect(p).toContainText(
            "L’île se dévoile à l’arrivée du navire.",
          );
          await expect(p).not.toContainText("Envoie un navire");
        } else {
          await expect(heading).toHaveText("Auréa");
        }
        const resumed = await read();
        expect(resumed.realm.ships).toEqual(underway.realm.ships);
        const chart = (save) =>
          save.realm.lands.map(({ id, name, x, z, known, owner }) => ({
            id,
            name,
            x,
            z,
            known,
            owner,
          }));
        expect(chart(resumed)).toEqual(chart(underway));
        expect([resumed.wood, resumed.food, resumed.energy]).toEqual([
          underway.wood,
          underway.food,
          underway.energy,
        ]);
        await page.locator("#isle").tap();
        await page.locator("#archipel").tap();
        await expect(heading).toHaveText("Auréa");
        expect(errors).toEqual([]);
      } finally {
        await page.close();
      }
    },
  );
}
