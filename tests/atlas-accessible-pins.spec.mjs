import { expect, test } from "@playwright/test";
import { generate, realm } from "../src/realm.ts";
import { create } from "../src/sim.ts";

test("Les îles annoncent la sélection et leur alerte sans ajouter de texte sur la carte", async ({
  browser,
  baseURL,
}, testInfo) => {
  const town = create(42);
  town.level = 5;
  town.event = town.birth = 99999;
  town.wood = 80;
  town.food = 90;
  town.realm = generate(42);
  const [capital, route, shortage, rival, unknown, , attacked] =
    town.realm.lands;
  for (const island of town.realm.lands) island.known = island !== unknown;
  Object.assign(route, { owner: 0, pop: 14, route: true, fort: 2 });
  Object.assign(shortage, { owner: 0, pop: 14, crisis: 150 });
  Object.assign(attacked, { owner: 0, pop: 14, route: true, fort: 2 });
  realm(town);
  shortage.town.food = 0;
  town.realm.ships.push(
    {
      from: rival.id,
      to: attacked.id,
      god: rival.owner,
      mission: "attack",
      start: 0,
      arrival: 120,
      end: 190,
      strength: 22,
      boost: 0,
    },
    {
      from: capital.id,
      to: shortage.id,
      god: 0,
      mission: "resupply",
      start: 0,
      arrival: 120,
      end: 190,
      strength: 0,
      boost: 0,
    },
  );

  const page = await browser.newPage({
    viewport: { width: 320, height: 568 },
    hasTouch: true,
  });
  try {
    await page.addInitScript(
      (saved) => localStorage.setItem("little-god-v1", JSON.stringify(saved)),
      town,
    );
    await page.goto(baseURL);
    await expect(page.locator("#resume")).toBeEnabled({ timeout: 45000 });
    await page.evaluate(() => {
      document.querySelector("#resume").click();
      document.querySelector("#pause").click();
    });
    await page.locator("#archipel").tap();

    const pins = page.locator("#pins");
    const active = pins.getByRole("button", { pressed: true });
    const trade = pins.getByRole("button", {
      name: route.name + " · Route commerciale",
      exact: true,
    });
    const delivery = pins.getByRole("button", {
      name: "Ravitaillement en mer vers " + shortage.name + " · 12 s · Pénurie",
      exact: true,
    });
    const assault = pins.getByRole("button", {
      name: attacked.name + " · Assaut signalé",
      exact: true,
    });
    const hidden = pins.getByRole("button", {
      name: "Explorer la brume " + unknown.id,
      exact: true,
    });

    await expect(active).toHaveAccessibleName(capital.name, { timeout: 5000 });
    await expect(trade).toHaveText("↝ " + route.name);
    await expect(delivery).toHaveText("⚠ " + shortage.name);
    await expect(delivery).toHaveAttribute("data-eta", "En mer · 12 s");
    await expect(assault).toHaveText("⚔ " + attacked.name);
    await expect(hidden).toHaveText("?");

    await trade.tap();
    await expect(active).toHaveAccessibleName(
      route.name + " · Route commerciale",
    );
    await expect(page.locator("#info h2")).toHaveText(route.name);
    await expect(active).toHaveCount(1);
    await testInfo.attach("Boutons de la carte annoncés au lecteur d’écran", {
      body: await pins.ariaSnapshot(),
      contentType: "text/plain",
    });

    await page.locator("#report").tap();
    await expect(active).toHaveCount(0);

    await page.setViewportSize({ width: 667, height: 375 });
    await assault.tap();
    await expect(active).toHaveAccessibleName(
      attacked.name + " · Assaut signalé",
    );
    await expect(page.locator("#info h2")).toHaveText(attacked.name);
    await expect(active).toHaveCount(1);
  } finally {
    await page.close();
  }
});
