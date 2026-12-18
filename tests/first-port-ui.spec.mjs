import { expect, test } from "@playwright/test";

import { cast, chooseVillagePlan, create, request, tick } from "../src/sim.ts";
function firstPort() {
  const town = create(42);
  if (!chooseVillagePlan(town, "harbor"))
    throw Error("Le plan port n’est pas possible");
  if (!cast(town, 1, { x: 0, z: 0 }))
    throw Error("La première prière n’a pas pu être lancée");
  town.tutorial = 1; // Same entry state as a real cast from the first advice.
  while (town.t < 2200) {
    const wish = request(town);
    if (wish?.i === 0) cast(town, 0, wish.target ?? { x: 0, z: 0 });
    if (
      town.level >= 2 &&
      town.food < town.people.length * 3 &&
      town.energy >= 18
    )
      cast(town, 2, { x: 0, z: 0 });
    tick(town);
    if (
      town.level === 3 &&
      town.wood >= 4 &&
      town.food >= 4 &&
      request(town)?.i !== 0 &&
      request(town)?.i !== 2
    )
      return town;
  }
  throw Error("La 4e maison n’a pas ouvert le port dans la partie témoin");
}

async function touch(page, button) {
  await expect(button).toBeVisible();
  const point = await button.evaluate((element) => {
    const { left, top, width, height } = element.getBoundingClientRect();
    const x = left + width / 2;
    const y = top + height / 2;
    return { x, y, hit: element.contains(document.elementFromPoint(x, y)) };
  });
  expect(point.hit, "le vrai centre du bouton doit rester tactile").toBe(true);
  await page.touchscreen.tap(point.x, point.y);
}

const saved = (page) =>
  page.evaluate(() => {
    // Sample the current state via the real save hook. The periodic save may
    // otherwise write a newer, already paused frame between two reads.
    window.dispatchEvent(new Event("pagehide"));
    return JSON.parse(localStorage.getItem("little-god-v1"));
  });

for (const viewport of [
  { width: 320, height: 568 },
  { width: 844, height: 390 },
]) {
  test(
    "La 4e maison donne un accès au premier voyage sans rien engager · " +
      viewport.width,
    async ({ browser, baseURL }) => {
      const town = firstPort();
      const page = await browser.newPage({
        viewport,
        hasTouch: true,
        isMobile: true,
      });
      try {
        await page.addInitScript(
          (initial) =>
            localStorage.setItem("little-god-v1", JSON.stringify(initial)),
          town,
        );
        await page.goto(baseURL);
        const resume = page.getByRole("button", { name: "Continuer" });
        await expect(resume).toBeEnabled({ timeout: 45000 });
        await touch(page, resume);
        await expect(page.locator("#village small")).toHaveText("4/5 maisons");
        const hint = page.locator("#hint");
        await expect(hint).toHaveText("Port ouvert · Voir l’archipel ›");
        expect(
          await hint.evaluate((el) => el.scrollWidth <= el.clientWidth),
        ).toBe(true);

        await touch(page, page.locator('nav button[aria-label="Pluie"]'));
        await expect(hint).toContainText(/^Pluie/);
        await touch(page, hint);
        await expect(hint).toHaveText("Port ouvert · Voir l’archipel ›");

        const before = await saved(page);
        expect(before.realm).toBeUndefined();
        await touch(page, hint);
        await expect(page.locator("#info")).toContainText(
          "Première expédition",
        );
        await expect(page.getByRole("dialog")).toHaveCount(0);
        await touch(page, page.locator("#seaPause"));
        await expect(page.locator("#seaPause")).toHaveAccessibleName("Reprendre");
        const port = await saved(page);
        expect(port.realm.ships).toHaveLength(0);
        expect(port.realm.lands.filter((l) => l.known)).toHaveLength(4);
        expect(port.casts).toBe(before.casts);
        const suggestion = page.getByRole("button", {
          name: "Voir une île à explorer",
        });
        await suggestion.scrollIntoViewIfNeeded();
        await touch(page, suggestion);
        await expect(page.locator("#info")).toContainText("Terre inconnue");
        expect(await saved(page)).toEqual(port);
        const explore = page.getByRole("button", {
          name: /Explorer.*4 bois.*4 vivres/,
        });
        await explore.scrollIntoViewIfNeeded();
        await touch(page, explore);
        const launched = await saved(page);
        expect(launched.realm.ships.map((f) => f.mission)).toEqual(["explore"]);
        expect(launched.wood).toBe(port.wood - 4);
        expect(launched.food).toBe(port.food - 4);
        expect(launched.realm.lands.filter((l) => l.known)).toHaveLength(4);
        await touch(page, page.locator("#isle"));
        await touch(page, page.locator("#pause"));
        await expect(hint).not.toContainText("Port ouvert");
      } finally {
        await page.close();
      }
    },
  );
}

test("Le raccourci de première exploration garde un fil clavier à 320", async ({
  browser,
  baseURL,
}) => {
  const page = await browser.newPage({
    viewport: { width: 320, height: 568 },
    hasTouch: true,
    isMobile: true,
  });
  try {
    await page.addInitScript(
      (initial) =>
        localStorage.setItem("little-god-v1", JSON.stringify(initial)),
      firstPort(),
    );
    await page.goto(baseURL);
    await touch(page, page.locator("#resume"));
    await touch(page, page.locator("#hint"));
    await touch(page, page.locator("#seaPause"));
    const before = await saved(page);
    const panel = page.locator("#info");
    const suggest = panel.locator('[data-action="suggest-exploration"]');
    await suggest.focus(); // Establish the starting control; do not activate by mouse.
    await page.keyboard.press("Enter");
    const heading = panel.getByRole("heading", { name: "Terre inconnue" });
    await expect(heading).toBeVisible();
    const focused = await page.evaluate(() => document.activeElement.tagName);
    await page.keyboard.press("Tab");
    const afterTab = await page.evaluate(() => ({
      id: document.activeElement.id,
      action: document.activeElement.dataset.action,
    }));
    expect({ focused, action: afterTab.action, id: afterTab.id }).toEqual({
      focused: "H2",
      action: "explore",
      id: "",
    });
    expect(await saved(page)).toEqual(before);
    await page.keyboard.press("Enter");
    const launched = await saved(page);
    expect(launched.realm.ships.map((f) => f.mission)).toEqual(["explore"]);
    expect([before.wood - launched.wood, before.food - launched.food]).toEqual([
      4, 4,
    ]);
    await expect(heading).toHaveText("Terre inconnue");
    await expect(panel.locator('[data-action="explore"]')).toBeDisabled();
  } finally {
    await page.close();
  }
});
