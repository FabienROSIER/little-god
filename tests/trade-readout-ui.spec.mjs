import { expect, test } from "@playwright/test";
import { generate } from "../src/realm.ts";
import { create } from "../src/sim.ts";

// Coordonnées produites par l’ancien tracé pour la graine 42.
const legacyChart = [
  [0, 0],
  [-0.7683205623179674, -10.406283558160068],
  [-10.65306043624878, 0.15506175719201565],
  [10.251782217994332, 10.574115772545337],
  [-10.791442377492785, -9.245687422156335],
  [-0.3815585430711508, 10.243803249299525],
  [9.550721212103962, -10.196713894605637],
  [-9.737858345732093, 9.314779044687747],
  [10.664189981296659, -0.39367342293262486],
];

for (const legacy of [false, true]) {
  test(
    "La fiche distingue potentiel et vraie caisse à 320 px (" +
      (legacy ? "sauvegarde héritée" : "carte récente") +
      ")",
    async ({ browser, baseURL }, testInfo) => {
      const page = await browser.newPage({
        viewport: { width: 320, height: 568 },
        hasTouch: true,
      });
      try {
        const town = create(42);
        Object.assign(town, {
          level: 5,
          food: 190,
          wood: 113,
          stone: 74,
          event: 99999,
          birth: 99999,
        });
        town.people.forEach((person) => (person.wait = 9999));
        const r = (town.realm = generate(42));
        if (legacy)
          for (const [id, [x, z]] of legacyChart.entries())
            Object.assign(r.lands[id], { x, z });
        Object.assign(r, { rank: 6, time: 40, next: 99999 });
        Object.assign(r.lands[1], { known: true, owner: -1 });
        Object.assign(r.lands[5], {
          known: true,
          owner: 0,
          pop: 14,
          route: true,
        });
        r.ships.push({
          from: 5,
          to: 0,
          god: 0,
          mission: "trade",
          start: 0,
          arrival: 90,
          end: 90,
          strength: 0,
          boost: 0,
        });

        await page.addInitScript(
          (saved) =>
            localStorage.setItem("little-god-v1", JSON.stringify(saved)),
          town,
        );
        await page.goto(baseURL);
        await expect(page.locator("#resume")).toBeEnabled({ timeout: 45000 });
        await page.evaluate(() => {
          document.querySelector("#resume").click();
          document.querySelector("#pause").click();
        });
        await page.locator("#archipel").tap();
        const panel = page.locator("#info");
        await expect(panel).toContainText(
          "Sylve · 12 bois et 3 or · dans 5 s",
          {
            timeout: 5000,
          },
        );

        await page.locator("#land-8").tap();
        await expect(panel).toContainText("Terre inconnue");
        await expect(panel).not.toContainText(/caisse|cargaison/i);

        await page.locator("#land-1").tap();
        await expect(panel).toContainText(
          "Sans route · Caisse possible : 16 vivres et 3 or",
        );
        await expect(panel).not.toContainText("/ 20 s");

        await page.locator("#land-5").tap();
        await expect(panel).toContainText(
          "Prochaine caisse · 12 bois et 3 or · dans 5 s",
        );
        await testInfo.attach("caisse en mer", {
          body: await page.screenshot(),
          contentType: "image/png",
        });

        await page.locator("#seaSpeed").tap();
        await page.locator("#seaSpeed").tap();
        // Immobiliser le monde dès le crédit, avant le départ récurrent suivant.
        const received = page.waitForFunction(
          () => {
            const gold = document.querySelector('#balance i[title="Or"]');
            if (gold?.textContent !== "43") return false;
            const pause = document.getElementById("seaPause");
            if (pause && !pause.classList.contains("resumeTime")) pause.click();
            return true;
          },
          undefined,
          { timeout: 30000 },
        );
        await Promise.all([received, page.locator("#seaPause").tap()]);
        await expect(page.locator("#seaPause")).toHaveAccessibleName(
          "Reprendre",
        );
        await expect(panel).toContainText(
          "Route ouverte · En attente de départ",
        );
        await expect(panel).not.toContainText("Prochaine caisse");
        await page.locator("#land-0").tap();
        await expect(panel).toContainText("Routes commerciales · 1");
        await expect(panel).not.toContainText(/Sylve · 12 bois et 3 or · dans/);
        await expect(panel).toContainText(
          "Caisse reçue · Sylve : +12 bois · +3 or",
        );
        await testInfo.attach("capital après la réception", {
          body: await page.screenshot(),
          contentType: "image/png",
        });
      } finally {
        await page.close();
      }
    },
  );
}
