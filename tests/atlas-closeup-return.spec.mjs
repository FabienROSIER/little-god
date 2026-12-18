import { expect, test } from "@playwright/test";
import { realm } from "../src/realm.ts";
import { create, tick } from "../src/sim.ts";

for (const [label, width, height] of [
  ["portrait", 320, 568],
  ["paysage", 667, 375],
]) {
  test(
    "Depuis une colonie, visite et retour à la carte restent au doigt (" +
      label +
      ")",
    async ({ browser, baseURL }, testInfo) => {
      const town = create(42);
      for (let i = 0; i < 32000 && town.level < 4; i++) tick(town);
      const model = realm(town);
      expect(model.lands[1].owner).toBe(-1);
      expect(model.ships).toHaveLength(0);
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
        await page.locator("#resume").tap();
        await page.locator("#archipel").tap();
        const pause = page.locator("#seaPause");
        await pause.tap();
        await expect(pause).toHaveAccessibleName("Reprendre");
        const info = page.locator("#info");
        const miel = page.locator("#land-1");
        await miel.tap();
        await expect(info.locator('[data-action="zoom"]')).toHaveText(
          "Vue rapprochée",
        );
        await page.getByRole("button", { name: /Fonder une colonie/ }).tap();
        await page
          .getByRole("button", { name: "Confirmer", exact: true })
          .tap();
        await expect(miel).toHaveAttribute("data-eta", /En mer/);

        // Regarder l’objectif de commerce pendant la véritable traversée.
        await page.locator("#report").tap();
        await expect(
          info.getByRole("heading", { name: "Chemins de victoire" }),
        ).toBeVisible();
        await expect(
          info.getByRole("listitem").filter({ hasText: "Commerce" }),
        ).toContainText("0 / 5 routes");
        await expect(miel).toHaveAttribute("data-eta", /En mer/);
        await page.locator("#seaSpeed").tap();
        await page.locator("#seaSpeed").tap();
        await pause.tap();

        await expect(miel).not.toHaveAttribute("data-eta", /./, {
          timeout: 35000,
        });
        await miel.tap();
        await expect(info.getByRole("heading", { name: "Miel" })).toBeVisible();
        await expect(info).toContainText("Colonie ·");
        const zoomIn = info.locator('[data-action="zoom"]');
        await expect(zoomIn).toHaveCount(1);
        const openHit = await zoomIn.evaluate((button) => {
          const { x, y, width, height } = button.getBoundingClientRect();
          const point = [x + width / 2, y + height / 2];
          const panel = button.closest("#info");
          const inside = panel.getBoundingClientRect();
          return {
            x: point[0],
            y: point[1],
            top: y,
            bottom: y + height,
            panelTop: inside.top,
            panelBottom: inside.bottom,
            scrollTop: panel.scrollTop,
            hit:
              document.elementFromPoint(...point)?.closest("button") === button,
          };
        });
        expect(openHit.scrollTop).toBe(0);
        const start = testInfo.outputPath("avant-visite-" + label + ".png");
        await page.screenshot({ path: start });
        expect(openHit.hit, JSON.stringify(openHit)).toBe(true);
        expect(openHit.top).toBeGreaterThanOrEqual(openHit.panelTop);
        expect(openHit.bottom).toBeLessThanOrEqual(openHit.panelBottom);
        await expect(zoomIn).toHaveText("Visiter l’île");
        await page.touchscreen.tap(openHit.x, openHit.y);
        await expect(page.locator("#waters")).toHaveClass(/closeup/);
        await expect(miel).not.toBeVisible();
        const census = info.getByRole("button", { name: "Voir les habitants" });
        await expect(census).toHaveCount(1);
        const residentHit = await census.evaluate((button) => {
          const box = button.getBoundingClientRect();
          const panel = button.closest("#info");
          const bounds = panel.getBoundingClientRect();
          const x = box.x + box.width / 2;
          const y = box.y + box.height / 2;
          return {
            x,
            y,
            atTop: panel.scrollTop === 0,
            fits: box.top >= bounds.top && box.bottom <= bounds.bottom,
            hit: document.elementFromPoint(x, y)?.closest("button") === button,
          };
        });
        expect(residentHit).toMatchObject({
          atTop: true,
          fits: true,
          hit: true,
        });
        await page.touchscreen.tap(residentHit.x, residentHit.y);
        await expect(page.getByRole("dialog").getByRole("heading")).toHaveText(
          /Miel · \d+ habitants/,
        );
        await expect(page.getByRole("dialog")).toContainText("Fatigue");
        await page.locator("#close").tap();
        await expect(page.getByRole("dialog")).toBeHidden();
        const capture = testInfo.outputPath("vue-rapprochee-" + label + ".png");
        await page.screenshot({ path: capture });
        await testInfo.attach("vue au moment de chercher la carte", {
          path: capture,
          contentType: "image/png",
        });

        // Pas de locator.tap ici : il ferait défiler le panneau à la place du joueur.
        const back = info.getByRole("button", { name: /Carte de l’archipel/ });
        const hit = await back.evaluate((button) => {
          const { x, y, width, height } = button.getBoundingClientRect();
          const point = [x + width / 2, y + height / 2];
          const panel = button.closest("#info");
          const inside = panel.getBoundingClientRect();
          return {
            x: point[0],
            y: point[1],
            buttonY: y,
            panelBottom: inside.bottom,
            scrollTop: panel.scrollTop,
            hit:
              document.elementFromPoint(...point)?.closest("button") === button,
          };
        });
        expect(hit.scrollTop).toBe(0);
        expect(
          hit.hit,
          "La carte doit répondre sans défiler (bouton y=" +
            hit.buttonY +
            " ; fin du panneau y=" +
            hit.panelBottom +
            ").",
        ).toBe(true);
        await page.touchscreen.tap(hit.x, hit.y);
        await expect(miel).toBeVisible();
        await expect(page.locator("#waters")).not.toHaveClass(/closeup/);
        if (label === "paysage") {
          await zoomIn.focus();
          await page.keyboard.press("Enter");
          await expect(back).toBeFocused();
          await page.keyboard.press("Space");
          await expect(miel).toBeFocused();
          await expect(pause).toHaveAccessibleName("Pause");
        }
        await page.locator("#land-3").tap();
        await expect(
          info.getByRole("heading", { name: "Opale" }),
        ).toBeVisible();
      } finally {
        await page.close();
      }
    },
  );
}
