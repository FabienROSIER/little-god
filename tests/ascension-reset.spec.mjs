import { expect, test } from "@playwright/test";
import { cast, request, tick } from "../src/sim.ts";
import { commerceVictory } from "./fixtures/ascension-victory.mjs";

const campaign = commerceVictory();
const profile = { record: 37, winter: 122, mirrors: 15, dawns: 2, medals: 3 };
const preferences = { audio: false, quality: 1 };
const read = (page) =>
  page.evaluate(() => ({
    raw: localStorage.getItem("little-god-v1"),
    profile: JSON.parse(localStorage.getItem("little-god-trials-v1")),
    preferences: JSON.parse(localStorage.getItem("little-god-preferences-v1")),
    writes: JSON.parse(
      sessionStorage.getItem("ascension-audit-writes") || "[]",
    ),
  }));

async function openVictory(browser, baseURL) {
  const page = await browser.newPage({
    viewport: { width: 320, height: 800 },
    hasTouch: true,
    isMobile: true,
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.stack ?? String(e)));
  await page.addInitScript(
    ({ campaign, profile, preferences }) => {
      if (!sessionStorage.getItem("ascension-audit-seeded")) {
        sessionStorage.setItem("ascension-audit-seeded", "1");
        localStorage.setItem("little-god-v1", JSON.stringify(campaign));
        localStorage.setItem("little-god-trials-v1", JSON.stringify(profile));
        localStorage.setItem(
          "little-god-preferences-v1",
          JSON.stringify(preferences),
        );
      }
      const write = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        const log = sessionStorage.getItem("ascension-audit-writes");
        if (this === localStorage && key === "little-god-v1" && log) {
          const s = JSON.parse(value),
            entries = JSON.parse(log);
          const refused =
            s.seed !== campaign.seed &&
            sessionStorage.getItem("ascension-audit-refusal") === "1";
          entries.push({
            document: performance.timeOrigin,
            seed: s.seed,
            legacy: s.legacy ?? 0,
            realm: Boolean(s.realm),
            favors: s.favors ?? 0,
            previousPrayer: s.answeredAt ?? null,
            previousRecovery: s.recovery ?? null,
            refused,
          });
          write.call(
            sessionStorage,
            "ascension-audit-writes",
            JSON.stringify(entries),
          );
          if (refused)
            throw new DOMException("Test de stockage", "QuotaExceededError");
        }
        return write.call(this, key, value);
      };
      const random = crypto.getRandomValues.bind(crypto);
      crypto.getRandomValues = (out) => {
        if (
          out instanceof Uint32Array &&
          out.length === 1 &&
          document.querySelector("dialog[open] h2")?.textContent === "Ascension"
        ) {
          out[0] = 42; // Known playable terrain for the real wood prayer below.
          return out;
        }
        return random(out);
      };
    },
    { campaign, profile, preferences },
  );
  await page.goto(baseURL);
  await expect(page.locator("#resume")).toBeEnabled({ timeout: 45000 });
  await page.evaluate(() => {
    document.querySelector("#resume").click();
    document.querySelector("#pause").click();
  });
  await page.locator("#archipel").tap();
  await page.locator("#report").tap();
  await expect(page.locator("#info h2")).toHaveText("Victoire · Commerce");
  await page.locator("#info [data-action=ascend]").tap();
  const dialog = page.getByRole("dialog", { name: "Ascension" });
  await expect(dialog).toBeVisible();
  await page.evaluate(() =>
    sessionStorage.setItem("ascension-audit-writes", "[]"),
  );
  return { page, dialog, errors };
}

test("Ascension réussie : nouvelle sauvegarde non écrasée et première prière réellement exaucée", async ({
  browser,
  baseURL,
}) => {
  const { page, dialog, errors } = await openVictory(browser, baseURL);
  try {
    expect(campaign.favors).toBeGreaterThan(0);
    expect(campaign.answeredAt).toBeGreaterThan(700);
    expect(campaign.recovery).toBeGreaterThan(0);
    const oldDocument = await page.evaluate(() => performance.timeOrigin);
    // A real navigation on a briefly slow connection leaves the previous frame alive.
    await page.route(
      (url) => new URL(baseURL).pathname === url.pathname,
      async (route) => {
        if (route.request().isNavigationRequest())
          await new Promise((resolve) => setTimeout(resolve, 180));
        await route.continue();
      },
    );
    await dialog
      .getByRole("button", { name: "Recommencer avec la bénédiction" })
      .tap();
    await page.waitForFunction(
      (old) => performance.timeOrigin !== old,
      oldDocument,
      { timeout: 45000 },
    );
    await expect(page.locator("#main")).toBeVisible({ timeout: 45000 });
    await page.locator("#pause").tap();
    const saved = await read(page),
      next = JSON.parse(saved.raw);
    const oldWrites = saved.writes.filter((w) => w.document === oldDocument);
    const played = structuredClone(next),
      wish = request(played);
    const castWorked = cast(played, 1, { x: 0, z: 0 });
    for (let i = 0; i < 160 && (played.favors ?? 0) === (next.favors ?? 0); i++)
      tick(played);
    console.log(
      JSON.stringify({
        oldWrites,
        next: {
          seed: next.seed,
          legacy: next.legacy,
          favors: next.favors ?? 0,
          answeredAt: next.answeredAt,
          recovery: next.recovery,
          people: next.people.length,
          realm: Boolean(next.realm),
        },
        wish: wish?.message ?? null,
        castWorked,
        favorsAfterDelivery: played.favors ?? 0,
        errors,
      }),
    );
    expect(oldWrites).toEqual([
      {
        document: oldDocument,
        seed: 42,
        legacy: (campaign.legacy ?? 0) + 1,
        realm: false,
        favors: 0,
        previousPrayer: null,
        previousRecovery: null,
        refused: false,
      },
    ]);
    expect(next.legacy).toBe((campaign.legacy ?? 0) + 1);
    expect(next.seed).not.toBe(campaign.seed);
    expect(next.people).toHaveLength(8);
    expect(next.realm).toBeUndefined();
    expect(next.favors ?? 0).toBe(0);
    expect(next.answeredAt).toBeUndefined();
    expect(next.recovery).toBeUndefined();
    expect(next.woodPrayer).toBeUndefined();
    expect(wish?.i).toBe(1);
    expect(castWorked).toBe(true);
    expect(played.favors).toBe(1);
    expect(
      played.log.some(
        (entry) =>
          entry.includes("Prière exaucée") &&
          entry.includes("a rapporté le bois"),
      ),
    ).toBe(true);
    expect(saved.profile).toEqual(profile);
    expect(saved.preferences).toEqual(preferences);
    expect(errors).toEqual([]);
    await page.screenshot({
      path: "captures/ascension-reprise-saine-320.png",
      animations: "disabled",
    });
  } finally {
    await page.close();
  }
});

test("Retour dans l’Ascension ne remplace ni la partie ni son réseau", async ({
  browser,
  baseURL,
}) => {
  const { page, dialog, errors } = await openVictory(browser, baseURL);
  try {
    const before = await read(page);
    await dialog.getByRole("button", { name: "Retour", exact: true }).tap();
    await expect(page.locator("#info h2")).toHaveText("Victoire · Commerce");
    expect(await read(page)).toEqual(before);
    expect(errors).toEqual([]);
  } finally {
    await page.close();
  }
});

test("Un refus d’enregistrement laisse la victoire et l’ancien monde intacts", async ({
  browser,
  baseURL,
}) => {
  const { page, dialog, errors } = await openVictory(browser, baseURL);
  try {
    await page.evaluate(() =>
      sessionStorage.setItem("ascension-audit-refusal", "1"),
    );
    const oldDocument = await page.evaluate(() => performance.timeOrigin);
    const { raw } = await read(page);
    await dialog
      .getByRole("button", { name: "Recommencer avec la bénédiction" })
      .tap();
    await expect(dialog).toContainText(
      "Sauvegarde impossible. Partie conservée.",
    );
    await dialog.getByRole("button", { name: "Retour", exact: true }).tap();
    await expect(page.locator("#info h2")).toHaveText("Victoire · Commerce");
    expect(await page.evaluate(() => performance.timeOrigin)).toBe(oldDocument);
    const after = await read(page);
    expect(after.raw).toBe(raw);
    expect(after.writes).toHaveLength(1);
    expect(after.writes[0].refused).toBe(true);
    expect(after.profile).toEqual(profile);
    expect(after.preferences).toEqual(preferences);
    expect(errors).toEqual([]);
  } finally {
    await page.close();
  }
});
