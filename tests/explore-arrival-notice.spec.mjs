import { expect, test } from "@playwright/test";
import { realm } from "../src/realm.ts";
import { create, populate } from "../src/sim.ts";

test.use({
  viewport: { width: 320, height: 568 },
  isMobile: true,
  hasTouch: true,
  reducedMotion: "reduce",
});

test("une exploration terminée remplace le départ sans rejouer à la reprise", async ({
  page,
  baseURL,
}) => {
  const town = create(2);
  populate(town, 14);
  Object.assign(town, {
    level: 3,
    wood: 50,
    food: 60,
    event: 999999,
    birth: 999999,
  });
  const land = realm(town)
    .lands.filter((isle) => !isle.known)
    .sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0];
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.addInitScript((saved) => {
    if (!sessionStorage.seededExploration) {
      localStorage.setItem("little-god-v1", JSON.stringify(saved));
      localStorage.setItem(
        "little-god-preferences-v1",
        JSON.stringify({ audio: false, quality: 1 }),
      );
      sessionStorage.seededExploration = "yes";
    }
    // Advance the frame clock only once the player has placed the order.
    // 220 ms per rendered frame stays below the engine's frame clamp.
    const realFrame = requestAnimationFrame.bind(window);
    let frameTime = performance.now();
    window.requestAnimationFrame = (fn) =>
      realFrame(() => fn((frameTime += window.testSailing ? 220 : 0)));
  }, town);

  const snapshot = () =>
    page.evaluate(() => {
      window.dispatchEvent(new Event("pagehide"));
      return JSON.parse(localStorage.getItem("little-god-v1"));
    });
  await page.goto(baseURL);
  await page.locator("#resume").tap();
  await page.locator("#archipel").tap();
  await page.locator("#seaSpeed").tap();
  await page.locator("#seaSpeed").tap();
  await expect(page.locator("#seaSpeed")).toHaveText("×4");
  const pin = page.locator("#land-" + land.id);
  const dispatch = page.locator("#dispatch");
  const status = page.locator("#discovery-status");
  await pin.tap();
  await expect(pin).not.toHaveAttribute("aria-label", new RegExp(land.name));
  const before = await snapshot();
  await page.locator("#info [data-action=explore]").tap();
  await expect(dispatch).toHaveText("Expédition en mer · Île voilée");
  await expect(status).toHaveText("");
  const underway = await snapshot();
  expect([before.wood - underway.wood, before.food - underway.food]).toEqual([
    4, 4,
  ]);
  expect(underway.realm.ships[0].mission).toBe("explore");
  expect(underway.realm.lands[land.id].known).toBe(false);

  await page.evaluate(() => {
    const live = document.querySelector("#discovery-status");
    window.testDiscoveryReceipts = [];
    new MutationObserver(() => {
      if (live.textContent) window.testDiscoveryReceipts.push(live.textContent);
    }).observe(live, { childList: true });
    window.testSailing = true;
  });
  await expect(status).toHaveText(new RegExp("^" + land.name + " découverte ·"));
  const label = await status.textContent();
  await expect(dispatch).toHaveText(label);
  const arrived = await snapshot();
  expect(arrived.realm.lands[land.id].known).toBe(true);
  expect(arrived.realm.ships.some((ship) => ship.mission === "explore")).toBe(
    false,
  );
  expect(await page.evaluate(() => window.testDiscoveryReceipts)).toEqual([
    label,
  ]);

  await page.reload();
  await page.locator("#resume").tap();
  await page.locator("#archipel").tap();
  await expect(status).toHaveText("");
  await expect(pin).toHaveAttribute("aria-label", new RegExp(land.name));
  expect((await snapshot()).realm.lands[land.id].known).toBe(true);
  expect(errors).toEqual([]);
});
