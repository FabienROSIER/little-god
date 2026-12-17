import { test, expect } from "@playwright/test";
import { advance, order } from "../src/realm.ts";
import { prepareSylve } from "./fixtures/sylve.mjs";

test("Le verdict de Sylve paraît sur la carte avant le rang obtenu au même tick", async ({
  browser,
  baseURL,
}, testInfo) => {
  const village = prepareSylve();
  village.realm.next = 1600; // No unrelated raid before this first offensive ends.
  const legacy = "Opale passe sous la bannière de Vous.";
  village.realm.history.unshift(legacy);
  const page = await browser.newPage({
    viewport: { width: 320, height: 568 },
    hasTouch: true,
    isMobile: true,
  });
  try {
    await page.addInitScript(
      (saved) => localStorage.setItem("little-god-v1", JSON.stringify(saved)),
      village,
    );
    await page.goto(baseURL);
    const resume = page.getByRole("button", { name: "Continuer" });
    await expect(resume).toBeEnabled({ timeout: 45000 });
    await resume.tap();
    await page.locator("#archipel").tap();
    await expect(page.locator("#report")).toContainText("Puissance maritime");
    await page.locator("#land-5").tap();
    await expect(page.locator("#info h2")).toHaveText("Sylve");
    const attack = page.locator('#info button[data-action="attack"]');
    await expect(attack).toBeEnabled();
    await attack.tap();
    await page.getByRole("button", { name: "Confirmer" }).tap();
    const grace = page.locator('#info button[data-action="grace"]');
    await expect(grace).toBeEnabled({ timeout: 12000 });
    await grace.tap();
    await expect(page.locator("#info")).toContainText("Grâce active");
    await page.locator("#seaSpeed").tap();
    await page.locator("#seaSpeed").tap();
    await page.evaluate(() => {
      const dispatch = document.querySelector("#dispatch");
      const rank = document.querySelector("#report");
      window.firstImperialHeadline = null;
      const read = () => {
        if (
          /Empire/.test(rank.textContent) &&
          window.firstImperialHeadline === null
        )
          window.firstImperialHeadline = dispatch.textContent;
      };
      const observer = new MutationObserver(read);
      observer.observe(dispatch, {
        childList: true,
        characterData: true,
        subtree: true,
      });
      observer.observe(rank, {
        childList: true,
        characterData: true,
        subtree: true,
      });
      read();
    });
    await expect(page.locator("#report")).toContainText("Empire", {
      timeout: 65000,
    });
    const headline = await page.evaluate(() => window.firstImperialHeadline);
    const state = await page.evaluate(() => {
      window.dispatchEvent(new Event("pagehide"));
      const s = JSON.parse(localStorage.getItem("little-god-v1"));
      return {
        t: s.realm.time,
        rank: s.realm.rank,
        owner: s.realm.lands[5].owner,
      };
    });
    expect(state.rank).toBe(8);
    expect(state.owner).toBe(0);
    await page.screenshot({
      path: testInfo.outputPath("verdict-carte-320.png"),
    });
    await page.locator("#dispatch").tap();
    const log = page.getByRole("dialog", { name: "Journal de bord" });
    await expect(log).toContainText("Sylve passe sous ta bannière.");
    await expect(log).toContainText(legacy);
    await expect(log).toContainText("Niveau 8 · Empire");
    console.info(
      `premier bandeau après victoire: ${headline}; sauvegarde : ${JSON.stringify(state)}; journal : ${(await log.locator("#modal-description").innerText()).split("\n").slice(0, 4).join(" | ")}`,
    );
    await page.screenshot({
      path: testInfo.outputPath("verdict-journal-320.png"),
    });
    await log.getByRole("button", { name: "Retour" }).tap();
    await expect(page.locator("#dispatch")).toHaveText("Niveau 8 · Empire", {
      timeout: 9000,
    });
    await page.locator("#isle").tap();
    await page.locator("#journal").tap();
    const chronicles = page.getByRole("dialog", { name: "Chroniques" });
    await expect(chronicles).toBeVisible();
    await expect(chronicles).not.toContainText("Sylve passe sous ta bannière.");
    await page.screenshot({
      path: testInfo.outputPath("verdict-chroniques-village-320.png"),
    });
    expect(headline).toBe("Sylve passe sous ta bannière.");
  } finally {
    await page.close();
  }
});

async function enterAtlas(browser, baseURL, village) {
  const page = await browser.newPage({
    viewport: { width: 320, height: 568 },
    hasTouch: true,
    isMobile: true,
  });
  await page.addInitScript(
    (saved) => localStorage.setItem("little-god-v1", JSON.stringify(saved)),
    village,
  );
  await page.goto(baseURL);
  const resume = page.getByRole("button", { name: "Continuer" });
  await expect(resume).toBeEnabled({ timeout: 45000 });
  await resume.tap();
  await page.locator("#archipel").tap();
  return page;
}

test("Un assaut réellement repoussé annonce la défaite sans créer un rang", async ({
  browser,
  baseURL,
}, testInfo) => {
  const village = prepareSylve();
  village.realm.next = 1600;
  // The actual 35/37 offensive is already underway ; without Grâce it loses.
  expect(order(village, 5, "attack")).toContain("Offensive · force 35");
  const raid = village.realm.ships.find(
    (fleet) => fleet.god === 0 && fleet.mission === "attack",
  );
  while (village.realm.time < raid.arrival) advance(village);
  const page = await enterAtlas(browser, baseURL, village);
  try {
    const headline = page.locator("#dispatch");
    await expect(headline).toContainText("Votre assaut a été repoussé", {
      timeout: 45000,
    });
    await expect(page.locator("#report")).toContainText(
      "Puissance maritime ✦ 7",
    );
    await page.screenshot({
      path: testInfo.outputPath("defaite-carte-320.png"),
    });
    await headline.tap();
    const log = page.getByRole("dialog", { name: "Journal de bord" });
    await expect(log).toContainText("Sylve · Votre assaut a été repoussé.");
    await expect(log).not.toContainText("Niveau 8");
  } finally {
    await page.close();
  }
});

test("Un autre assaut en cours garde le bandeau pendant la victoire de Sylve", async ({
  browser,
  baseURL,
}, testInfo) => {
  const village = prepareSylve();
  const map = village.realm;
  map.next = 1600;
  expect(order(village, 5, "attack")).toContain("Offensive · force 35");
  expect(order(village, 5, "grace")).toContain("Grâce");
  const attack = map.ships.find(
    (fleet) => fleet.god === 0 && fleet.mission === "attack",
  );
  while (map.time < attack.arrival) advance(village);
  // The live rival raid ends after Sylve's real conquest, so its alert must win.
  map.ships.push({
    from: 4,
    to: 1,
    mission: "raid",
    god: map.lands[4].owner,
    start: map.time,
    arrival: map.time + 25,
    end: attack.end + 210,
    strength: 12,
    boost: 0,
  });
  const page = await enterAtlas(browser, baseURL, village);
  try {
    const headline = page.locator("#dispatch");
    await expect(headline).toContainText("attaque Opale");
    await page.locator("#seaSpeed").tap();
    await expect(page.locator("#report")).toContainText("Empire", {
      timeout: 45000,
    });
    await expect(headline).toContainText("attaque Opale");
    await expect(headline).not.toContainText("bannière");
    await page.screenshot({
      path: testInfo.outputPath("urgence-pendant-victoire-320.png"),
    });
    await headline.tap();
    await expect(page.locator("#info h2")).toHaveText("Opale");
    await expect(
      page.getByRole("dialog", { name: "Journal de bord" }),
    ).toBeHidden();
  } finally {
    await page.close();
  }
});
