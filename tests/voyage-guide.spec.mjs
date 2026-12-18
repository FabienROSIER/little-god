import { expect, test } from "@playwright/test";
import { create } from "../src/sim.ts";
import { realm } from "../src/realm.ts";
for (const [label, width, height] of [
  ["portrait", 320, 740],
  ["paysage", 844, 390],
]) {
  test(
    "La destination et le temps de mer restent lisibles hors fiche (" +
      label +
      ")",
    async ({ browser, baseURL }) => {
      const town = create(1);
      town.level = 3;
      town.wood = 55;
      town.stone = 55;
      town.food = 180;
      town.event = town.birth = 99999;
      town.sites.push({
        kind: "Maison",
        x: 2,
        z: 5,
        stock: 0,
        fire: 0,
        built: 0.1,
        tier: 1,
      });
      town.people.forEach((v) => (v.wait = 9999));
      const r = realm(town);
      const target = r.lands
        .filter((l) => !l.known)
        .sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0];
      const adversary = r.lands.find((l) => l.owner > 0 && l.known);
      r.ships.push({
        from: adversary.id,
        to: adversary.id === 3 ? 5 : 3,
        god: adversary.owner,
        mission: "attack",
        start: 0,
        arrival: 1200,
        end: 1300,
        strength: 1,
        boost: 0,
      });
      const rival = r.ships[0].to;
      const page = await browser.newPage({
        viewport: { width, height },
        hasTouch: true,
      });
      const errors = [];
      page.on("pageerror", (e) => errors.push(String(e)));
      try {
        await page.addInitScript(
          (s) => localStorage.setItem("little-god-v1", JSON.stringify(s)),
          town,
        );
        await page.goto(baseURL);
        await expect(page.locator("#resume")).toBeEnabled({ timeout: 45000 });
        await page.evaluate(() => {
          document.querySelector("#resume").click();
          document.querySelector("#pause").click();
        });
        await page.locator("#archipel").tap();
        await page
          .getByRole("button", { name: "Voir une île à explorer" })
          .tap();
        await expect(page.locator("#info")).toContainText("Terre inconnue");
        const pin = page.locator("#land-" + target.id),
          enemy = page.locator("#land-" + rival);
        const unmarked = await pin.boundingBox();
        const orderButton = page.locator("[data-action=explore]");
        await expect(orderButton).toContainText("4 bois · 4 vivres");
        await expect(orderButton).toContainText("Traversée ≈ 10 s de jeu");
        await expect(orderButton).not.toContainText(target.name);
        await expect(orderButton).toBeInViewport({ ratio: 1 });
        await orderButton.tap();
        await expect(page.locator("#dispatch")).not.toContainText(target.name);
        await expect(pin).toHaveAttribute("data-eta", "En mer · 10 s");
        await expect(pin).toHaveAccessibleName(
          /Exploration en mer vers la brume/,
        );
        expect(await pin.boundingBox()).toEqual(unmarked);
        expect(
          await pin.evaluate(
            (node) => getComputedStyle(node, "::after").content,
          ),
        ).toContain("10 s");
        await expect(enemy).not.toHaveAttribute("data-eta", /./);

        await page.locator("#report").tap();
        await expect(page.locator("#info")).not.toContainText("Terre inconnue");
        await expect(pin).toHaveAttribute("data-eta", "En mer · 10 s");
        await page.screenshot({
          path: "captures/voyage-guide-" + label + ".png",
        });
        await pin.tap();
        await expect(page.locator("#info")).toContainText(
          "Exploration · Vous · 10 s",
        );

        await page.locator("#seaSpeed").tap();
        await page.locator("#seaSpeed").tap();
        await page.locator("#seaPause").tap();
        await expect(pin).toHaveAccessibleName(target.name, { timeout: 35000 });
        await expect(pin).not.toHaveAttribute("data-eta", /./);
        await expect(page.locator("#info")).toContainText(target.name);
        await expect(page.locator("#dispatch")).toContainText(
          target.name + " découverte",
        );
        expect(errors).toEqual([]);
      } finally {
        await page.close();
      }
    },
  );
}
