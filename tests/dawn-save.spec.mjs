import { expect, test } from "@playwright/test";
import { create } from "../src/sim.ts";

test.use({ hasTouch: true, isMobile: true });

const villageKey = "little-god-v1";
const profileKey = "little-god-trials-v1";
const achieved = {
  record: 0,
  hard: 0,
  day: 0,
  daily: 0,
  wins: 1,
  dawns: 1,
  medals: 0,
  winter: 2842,
  refuge: 0,
  mirrors: 0,
};
const campaign = create(42);
Object.assign(campaign, {
  dry: 800,
  food: 12,
  energy: 17,
  wood: 4,
  event: 99999,
});
campaign.sites.find((b) => b.kind === "Maison").fire = 50;

const read = (page) =>
  page.evaluate(
    ([v, p]) => ({
      town: JSON.parse(localStorage.getItem(v)),
      profile: JSON.parse(localStorage.getItem(p)),
    }),
    [villageKey, profileKey],
  );

async function openChronicles(page) {
  // Pause in the same event-loop turn as the menu begins the village.
  const resume = page.locator("#resume");
  await expect(resume).toBeEnabled();
  await resume.evaluate((button) => {
    button.click();
    document.querySelector("#pause").click();
  });
  await page.locator("#journal").tap();
  return page.getByRole("dialog", { name: "Chroniques" });
}

for (const rejected of ["", villageKey, profileKey]) {
  test("Aube : " + (rejected || "sauvegarde normale"), async ({ page }) => {
    const trace = [];
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    page.on("console", (m) => {
      if (m.text().startsWith("DAWN_WRITE "))
        trace.push(JSON.parse(m.text().slice("DAWN_WRITE ".length)));
    });
    await page.setViewportSize({ width: 320, height: 640 });
    await page.addInitScript(
      ({ v, p, achieved, campaign, rejected }) => {
        const original = Storage.prototype.setItem;
        if (!sessionStorage.getItem("test-dawn-seeded")) {
          original.call(localStorage, v, JSON.stringify(campaign));
          original.call(localStorage, p, JSON.stringify(achieved));
          sessionStorage.setItem("test-dawn-seeded", "1");
        }
        window.__dawnClick = false;
        let applying = false;
        document.addEventListener(
          "click",
          (event) => {
            applying =
              event.target
                .closest("button")
                ?.textContent.startsWith("Utiliser une Aube") ?? false;
          },
          true,
        );
        window.addEventListener("click", () => {
          applying = false;
        });
        Storage.prototype.setItem = function (key, value) {
          if (window.__dawnClick && this === localStorage) {
            const denied = rejected === key;
            // Keep the failure active through reload/pagehide, but audit only
            // writes during this click, not unrelated periodic autosaves.
            if (applying)
              console.log("DAWN_WRITE " + JSON.stringify({ key, denied }));
            if (denied)
              throw new DOMException(
                "Test de sauvegarde",
                "QuotaExceededError",
              );
          }
          return original.call(this, key, value);
        };
      },
      { v: villageKey, p: profileKey, achieved, campaign, rejected },
    );
    await page.goto("./");
    let chronicles = await openChronicles(page);
    const before = await read(page);
    await page.evaluate(() => {
      window.__dawnClick = true;
    });
    await chronicles
      .getByRole("button", { name: "Utiliser une Aube (1)" })
      .tap();

    if (rejected) {
      // Read both storage keys before pagehide. This fails on the original code
      // before waiting for the new, required error announcement.
      expect(await read(page)).toEqual(before);
      const message = chronicles.getByRole("alert");
      await expect(message).toBeInViewport();
      await expect(page.locator("#energy b")).toContainText(
        Math.floor(before.town.energy) + " / 100",
      );
      await expect(message).toContainText(/Aube conservée/);
      await expect(
        chronicles.getByRole("button", { name: "Utiliser une Aube (1)" }),
      ).toBeVisible();
      if (rejected === profileKey)
        expect(trace).toEqual([{ key: profileKey, denied: true }]);
      else
        expect(trace).toEqual([
          { key: profileKey, denied: false },
          { key: villageKey, denied: true },
          { key: profileKey, denied: false },
        ]);
      await page.reload();
      chronicles = await openChronicles(page);
      expect(await read(page)).toEqual(before);
      // The injection does not apply after reload. Tapping the same Aube now
      // works once, so a failed write was not mistaken for consumption.
      await chronicles
        .getByRole("button", { name: "Utiliser une Aube (1)" })
        .tap();
    }
    await expect(chronicles).toBeHidden();
    const treated = await read(page);
    expect(treated.profile).toEqual({ ...before.profile, dawns: 0 });
    expect(treated.town.dry).toBe(0);
    expect(treated.town.energy).toBe(100);
    expect(treated.town.food).toBe(before.town.food + 40);
    expect(treated.town.sites.every((b) => b.fire === 0)).toBe(true);
    expect(treated.town.people.every((person) => person.bless === 350)).toBe(
      true,
    );
    if (!rejected)
      expect(trace).toEqual([
        { key: profileKey, denied: false },
        { key: villageKey, denied: false },
      ]);
    await page.reload();
    chronicles = await openChronicles(page);
    expect(await read(page)).toEqual(treated);
    await expect(
      chronicles.getByRole("button", { name: /Utiliser une Aube/ }),
    ).toHaveCount(0);
    expect(errors).toEqual([]);
  });
}
