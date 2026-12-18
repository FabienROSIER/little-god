import { test, expect } from "@playwright/test";
import { create, tick } from "../src/sim.ts";
import { advance, order, realm, warning } from "../src/realm.ts";
test.use({ viewport: { width: 844, height: 390 }, hasTouch: true });
for (const defense of [false, true])
  test(
    defense
      ? "Défense de la colonie"
      : "Cité sacrée, colonisation, commerce et conquête",
    async ({ page }) => {
      const errors = [];
      page.on("pageerror", (e) => errors.push(String(e)));
      page.on("console", (m) => {
        if (m.type() === "error") errors.push(m.text());
      });
      const city = create(42);
      for (let i = 0; i < 32000 && city.people.length < 60; i++) tick(city);
      const tap = (sel) => page.locator(sel).tap({ timeout: 35000 });
      const action = (key) => tap("[data-action=" + key + "]");
      const capture = (name) =>
        page.screenshot({ path: "captures/archipel-" + name + ".png" });

      async function resume(city) {
        if (city)
          await page.addInitScript((s) => {
            if (!sessionStorage.getItem("seeded")) {
              localStorage.setItem("little-god-v1", JSON.stringify(s));
              sessionStorage.setItem("seeded", "yes");
            }
          }, city);
        if (city) await page.goto("./");
        else await page.reload();
        await tap("#resume");
        await tap("#archipel");
      }
      if (!defense) {
        await resume(city);
        await tap("#land-1");
        await capture("carte");
        await action("settle");
        await expect(page.locator("dialog h2")).toHaveText("Miel");
        await tap("dialog article button");
        await tap("#seaSpeed");
        await tap("#seaSpeed");
        await action("route");
        const route = page.locator("#info");
        const realRoute =
          /Route ouverte · En attente de départ|Prochaine caisse · 16 vivres et 3 or · dans \d+ s/;
        await expect(route).toContainText(realRoute);
        await tap("#isle");
        await page.setViewportSize({ width: 390, height: 844 });
        await capture("village");
        await resume();
        await tap("#land-1");
        await expect(route).toContainText(realRoute);
        expect(
          await page.evaluate(
            () =>
              JSON.parse(localStorage.getItem("little-god-v1")).realm.lands[1]
                .route,
          ),
        ).toBe(true);
        await action("zoom");
        await capture("colonie");
        await action("census");
        await expect(page.locator("dialog article")).toContainText(
          city.people.at(-1).name,
        );
        await capture("habitants");
        await tap("#close");
        await expect(page.locator("#waters")).toHaveClass(/closeup/);
        await page.mouse.move(110, 260);
        await page.mouse.down();
        await page.mouse.move(187, 260, { steps: 4 });
        await page.mouse.up();
        await capture("rotation");
        await action("zoom");
        await tap("#land-3");
        await expect(page.locator("#info")).toContainText(
          "Pression des rivaux",
        );
        await action("attack");
        await tap("dialog article button");
        await tap("#seaPause");
        await action("grace");
        await expect(page.locator("#info")).toContainText("Grâce active");
        await tap("#seaPause");
        await tap("#seaSpeed");
        await tap("#seaSpeed");
        await expect(page.locator("#info")).toContainText("Colonie", {
          timeout: 40000,
        });
        await capture("conquete");
      } else {
        await page.setViewportSize({ width: 390, height: 844 });
        const r = realm(city);
        order(city, 1, "settle");
        for (let i = 0; i < 5000 && warning(r)?.to !== 1; i++) advance(city);
        expect(warning(r)?.to).toBe(1);
        await resume(city);
        await tap("#seaPause");
        await expect(page.locator("#dispatch")).toContainText("attaque");
        await action("shield");
        await expect(
          page.locator("#info p").filter({ hasText: "Loyauté" }),
        ).toContainText("Bouclier");
        await expect(page.locator("#info .safe")).toContainText(
          "Bouclier actif",
        );
        await capture("defense");
        await tap("#seaSpeed");
        await tap("#seaSpeed");
        await tap("#seaPause");
        await expect(page.locator("#dispatch")).toContainText("repoussé", {
          timeout: 40000,
        });
        await tap("#report");
        await expect(page.locator("#info")).toContainText(
          "Chemins de victoire",
        );
      }
      expect(errors).toEqual([]);
    },
  );
test("Un élan sur la plage renverse un combat mal engagé", async ({ page }) => {
  const s = create(42);
  for (let i = 0; i < 32000 && s.people.length < 60; i++) tick(s);
  const r = realm(s);
  order(s, 3, "attack");
  const f = r.ships[0];
  f.strength = 18;
  r.time = f.end - 70;
  await page.addInitScript(
    (s) => localStorage.setItem("little-god-v1", JSON.stringify(s)),
    s,
  );
  await page.goto("./");
  await page.tap("#resume");
  await page.tap("#pause");
  await page.tap("#archipel");
  await page.tap("#land-3");
  await page.tap("[data-action=zoom]");
  await expect(page.locator("#info .danger")).toContainText("Défense favorite");
  await page.tap("#seaPause");
  const final = page.locator("[data-action=surge]");
  await expect(final).toBeEnabled({ timeout: 15000 });
  await page.tap("#seaPause");
  await final.tap();
  await expect(page.locator("#info .safe")).toContainText("Avantage offensif");
  await page.screenshot({ path: "captures/archipel-elan.png" });
  await page.tap("#seaPause");
  await expect(page.locator("#info")).toContainText("Colonie", {
    timeout: 30000,
  });
});
