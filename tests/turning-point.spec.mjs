import { expect, test } from "@playwright/test";
import { create, populate } from "../src/sim.ts";
import { advance, generate } from "../src/realm.ts";
import { takeOrder } from "../src/turning-point.ts";

function winner(archived) {
  const town = create(42);
  Object.assign(town, {
    level: 4,
    wood: 80,
    stone: 60,
    food: 140,
    event: 99999,
  });
  populate(town, 12 - town.people.length);
  town.realm = generate(42);
  takeOrder(town, 1, "settle");
  while (town.realm.lands[1].owner !== 0 && town.realm.time < 200)
    advance(town);
  if (!archived) delete town.turningPoint;
  town.realm.victories.push("Commerce");
  return town;
}
async function waitForPractice(page) {
  // Navigation resolves before the asynchronous WebGL module mounts the board.
  await expect(page.locator("#practice-exit")).toBeVisible({ timeout: 30000 });
  await expect(page.locator("#info").getByText("Autre histoire · non sauvegardée")).toBeVisible();
}
for (const viewport of [
  { width: 320, height: 568 },
  { width: 844, height: 390 },
]) {
  test(
    "Depuis la victoire, tester la première fondation sans modifier la campagne · " +
      viewport.width,
    async ({ browser, baseURL }) => {
      const page = await browser.newPage({ viewport, hasTouch: true });
      const resume = page.locator("#resume");
      const panel = page.locator("#info");
      const key = "little-god-v1";
      const rewards = { dawns: 2, record: 987, winter: 192, medals: 2 };
      const rewardBytes = () =>
        page.evaluate(() => localStorage.getItem("little-god-trials-v1"));
      const snapshot = () => page.evaluate((k) => localStorage.getItem(k), key);
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      try {
        const fixture = winner(true);
        await page.addInitScript(
          ({ saved, rewards }) => {
            if (!localStorage.getItem("little-god-v1"))
              localStorage.setItem("little-god-v1", JSON.stringify(saved));
            if (!localStorage.getItem("little-god-trials-v1"))
              localStorage.setItem(
                "little-god-trials-v1",
                JSON.stringify(rewards),
              );
          },
          { saved: fixture, rewards },
        );
        await page.goto(baseURL);
        await expect(resume).toBeEnabled();
        await resume.tap();
        await page.locator("#pause").tap();
        await page.locator("#archipel").tap();
        await page.locator("#report").tap();
        await expect(panel.locator("h2")).toHaveText("Victoire · Commerce");
        const original = JSON.parse(await snapshot());
        expect(original.realm.lands[1].owner).toBe(0);
        await panel.getByRole("button", { name: "Et si… ?" }).tap();
        const confirmation = page.getByRole("dialog");
        await expect(confirmation).toContainText("royaume reste intact");
        if (viewport.width === 320) {
          await page.evaluate(() => {
            window.setItemBeforeQuota = Storage.prototype.setItem;
            Storage.prototype.setItem = function (key, raw) {
              if (key === "little-god-v1" && JSON.parse(raw).turningPoint)
                throw new DOMException("stockage plein", "QuotaExceededError");
              return window.setItemBeforeQuota.call(this, key, raw);
            };
          });
          await confirmation
            .getByRole("button", { name: "Essayer cette bifurcation" })
            .tap();
          await expect(confirmation).toContainText(
            "Impossible d’ouvrir l’essai. Royaume conservé.",
          );
          await expect(page).not.toHaveURL(/#bifurcation$/);
          expect(await snapshot()).toBe(JSON.stringify(original));
          await page.evaluate(() => {
            Storage.prototype.setItem = window.setItemBeforeQuota;
          });
        }
        await confirmation
          .getByRole("button", { name: "Essayer cette bifurcation" })
          .tap();
        await expect(page).toHaveURL(/#bifurcation$/);
        await waitForPractice(page);
        await expect(panel.locator("h2")).toHaveText(
          fixture.realm.lands[1].name,
        );
        await expect(
          panel.getByRole("button", {
            name: "Fonder une colonie",
            exact: false,
          }),
        ).toBeEnabled();
        const preExit = await snapshot();
        expect(preExit).toBe(JSON.stringify(original));
        await panel
          .getByRole("button", { name: "Fonder une colonie", exact: false })
          .tap();
        await page
          .getByRole("dialog")
          .getByRole("button", { name: "Confirmer", exact: true })
          .tap();
        await expect(page.locator("#land-1")).toHaveAccessibleName(/en mer/i);
        await expect(panel.getByRole("button", { name: /Garder les colons/ })).toHaveCount(0);
        expect(await snapshot()).toBe(preExit);
        const exit = page.getByRole("button", {
          name: "Revenir à mon royaume",
        });
        await expect(exit).toBeVisible();
        await page.locator("#report").tap();
        await expect(panel.locator("h2")).toHaveText("Chemins de victoire");
        const currentScroll = await panel.evaluate((node) => {
          node.scrollTop = node.scrollHeight;
          return node.scrollTop;
        });
        expect(currentScroll).toBeGreaterThan(0);
        const reachable = await exit.evaluate((node) => {
          const b = node.getBoundingClientRect();
          return node.contains(
            document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2),
          );
        });
        expect(reachable).toBe(true);
        await page.locator("#isle").tap();
        await expect(page.locator("#trials")).toHaveAccessibleName(
          "Revenir à mon royaume",
        );
        await page.locator("#journal").tap();
        await expect(
          page
            .getByRole("dialog")
            .getByRole("button", { name: /Utiliser une Aube/ }),
        ).toHaveCount(0);
        await expect(page.locator("#arena")).toBeHidden();
        expect(await rewardBytes()).toBe(JSON.stringify(rewards));
        await page
          .getByRole("dialog")
          .getByRole("button", { name: "Retour", exact: true })
          .tap();
        await page.locator("#archipel").tap();
        await exit.tap();
        await page
          .getByRole("dialog")
          .getByRole("button", { name: "Quitter l’essai" })
          .tap();
        await expect(page).not.toHaveURL(/#bifurcation$/);
        await expect(resume).toBeEnabled();
        expect(await snapshot()).toBe(preExit);
        expect(await rewardBytes()).toBe(JSON.stringify(rewards));
        expect(errors).toEqual([]);
      } finally {
        await page.close();
      }
    },
  );
}

test("une victoire ancienne reste jouable sans inventer un souvenir", async ({
  page,
  baseURL,
}) => {
  await page.addInitScript(
    (saved) => localStorage.setItem("little-god-v1", JSON.stringify(saved)),
    winner(false),
  );
  await page.goto(baseURL);
  await expect(page.locator("#resume")).toBeEnabled();
  await page.locator("#resume").click();
  await page.locator("#pause").click();
  await page.locator("#archipel").click();
  await page.locator("#report").click();
  const panel = page.locator("#info");
  await expect(panel.locator("h2")).toHaveText("Victoire · Commerce");
  await expect(panel.getByRole("button", { name: "Ascension" })).toBeVisible();
  await expect(panel.getByRole("button", { name: "Et si… ?" })).toHaveCount(0);
  await expect(
    panel.getByText(
      "Ton premier départ pourra être rejoué dans un prochain royaume.",
    ),
  ).toBeVisible();
});

test("seule la vraie confirmation de fondation crée le souvenir dans la sauvegarde", async ({
  browser,
  baseURL,
}) => {
  const page = await browser.newPage({
    viewport: { width: 320, height: 568 },
    hasTouch: true,
  });
  const point = winner(true).turningPoint;
  const snapshot = () =>
    page.evaluate(() => JSON.parse(localStorage.getItem("little-god-v1")));
  try {
    await page.addInitScript(
      (saved) => localStorage.setItem("little-god-v1", JSON.stringify(saved)),
      point.snapshot,
    );
    await page.goto(baseURL);
    await expect(page.locator("#resume")).toBeEnabled();
    await page.locator("#resume").tap();
    await page.locator("#pause").tap();
    await page.locator("#archipel").tap();
    await page.locator("#land-1").tap();
    const settle = page
      .locator("#info")
      .getByRole("button", { name: /Fonder une colonie/ });
    const dialog = page.getByRole("dialog");
    await settle.tap();
    await dialog.getByRole("button", { name: "Retour", exact: true }).tap();
    const original = await snapshot();
    expect(original.turningPoint).toBeUndefined();
    expect(original.realm.ships).toHaveLength(0);
    await settle.tap();
    await dialog.getByRole("button", { name: "Confirmer", exact: true }).tap();
    const next = await snapshot();
    expect(next.realm.ships).toHaveLength(1);
    expect(next.turningPoint).toMatchObject({ version: 1, island: 1 });
    expect(next.turningPoint.snapshot.people).toEqual(original.people);
    expect(next.turningPoint.snapshot.realm.ships).toHaveLength(0);
    expect(next.turningPoint.snapshot.turningPoint).toBeUndefined();
    expect(next.realm.ships[0].founders.map((p) => p.name)).toEqual(
      original.people.slice(-5).map((p) => p.name),
    );
    expect(next.people).toHaveLength(original.people.length - 5);
  } finally {
    await page.close();
  }
});

test("recharger l’essai revient à son départ ; quitter relit l’autre onglet", async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({
    viewport: { width: 844, height: 390 },
    hasTouch: true,
  });
  const practice = await context.newPage();
  const actual = await context.newPage();
  const key = "little-god-v1";
  try {
    await actual.goto(baseURL);
    await actual.evaluate(
      ({ key, initial }) => localStorage.setItem(key, JSON.stringify(initial)),
      { key, initial: winner(true) },
    );
    await practice.goto(baseURL + "#bifurcation");
    const panel = practice.locator("#info");
    await waitForPractice(practice);
    const propose = panel.getByRole("button", { name: /Fonder une colonie/ });
    await propose.tap();
    await practice
      .getByRole("dialog")
      .getByRole("button", { name: "Confirmer", exact: true })
      .tap();
    await expect(practice.locator("#land-1")).toHaveAccessibleName(/en mer/i);
    await practice.reload();
    await waitForPractice(practice);
    await expect(propose).toBeEnabled();
    await expect(practice.locator("#land-1")).not.toHaveAccessibleName(
      /en mer/i,
    );
    const freshWinner = await actual.evaluate((k) => {
      const current = JSON.parse(localStorage.getItem(k));
      current.realm.victories.push("Foi");
      const next = JSON.stringify(current);
      localStorage.setItem(k, next);
      return next;
    }, key);
    // A throttled mobile transition may show the menu before WebGL is ready.
    let delayedBoots = 0;
    await practice.route(/\/assets\/main-[^/]+\.js(?:\?.*)?$/, async (route) => {
      delayedBoots++;
      await new Promise((resolve) => setTimeout(resolve, 6200));
      await route.continue();
    });
    await practice.locator("#practice-exit").tap();
    await practice
      .getByRole("dialog")
      .getByRole("button", { name: "Quitter l’essai" })
      .tap();
    await expect(practice.locator("#resume")).toBeEnabled({ timeout: 30000 });
    await expect(practice.locator("#startup-error")).toBeHidden();
    expect(delayedBoots).toBe(1);
    expect(await practice.evaluate((k) => localStorage.getItem(k), key)).toBe(
      freshWinner,
    );
    await practice.locator("#resume").tap();
    await practice.locator("#pause").tap();
    await practice.locator("#archipel").tap();
    await practice.locator("#report").tap();
    await expect(panel.locator("h2")).toHaveText("Victoire · Commerce, Foi");
  } finally {
    await context.close();
  }
});

test("le bilan de l’essai rapproche deux vrais premiers titres sans toucher au royaume", async ({
  browser,
  baseURL,
}) => {
  const page = await browser.newPage({ viewport: { width: 320, height: 568 }, hasTouch: true });
  const town = winner(true);
  town.turningPoint.snapshot.level = 5;
  town.turningPoint.snapshot.realm.pacts = [1, 2, 3, 4, 5];
  town.turningPoint.snapshot.realm.time = 9;
  const raw = JSON.stringify(town);
  try {
    await page.addInitScript((save) => {
      if (!localStorage.getItem("little-god-v1"))
        localStorage.setItem("little-god-v1", save);
    }, raw);
    await page.goto(baseURL + "#bifurcation");
    const panel = page.locator("#info");
    await waitForPractice(page);
    await page.locator("#report").tap();
    const verdict = panel.locator(".practice-verdict");
    await expect(verdict).toContainText("Royaume : Commerce", { timeout: 5000 });
    await expect(verdict).toContainText("Cet essai : aucun titre");
    await page.getByRole("button", { name: town.turningPoint.snapshot.realm.lands[1].name, exact: true }).tap();
    const wait = panel.getByRole("button", { name: /Garder les colons/ });
    await expect(wait).toBeInViewport({ timeout: 5000 });
    await wait.tap();
    await expect(page.locator("#seaPause")).toHaveAccessibleName("Pause");
    await expect(wait).toHaveCount(0);
    await page.locator("#report").tap();
    await expect(panel.getByRole("heading", { name: "Victoire · Diplomatie" })).toBeVisible();
    await expect(verdict).toContainText("Cet essai : Diplomatie");
    await expect(panel.getByRole("button", { name: "Ascension" })).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem("little-god-v1"))).toBe(raw);
    await page.getByRole("button", { name: "Revenir à mon royaume" }).tap();
    await page.getByRole("button", { name: "Quitter l’essai" }).tap();
    await expect(page.locator("#resume")).toBeEnabled();
    expect(await page.evaluate(() => localStorage.getItem("little-god-v1"))).toBe(raw);
  } finally {
    await page.close();
  }
});
