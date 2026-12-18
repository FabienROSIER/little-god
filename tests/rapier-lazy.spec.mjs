import { expect, test } from "@playwright/test";
import { create } from "../src/sim.ts";

const asset = /\/rapier-[^/]+\.js(?:\?|$)/;
const viewport = { width: 844, height: 390 };
const land = [422, 172];
const warm = (page) => page.locator("body").getAttribute("data-physics");
const save = (page) =>
  page.evaluate(() => {
    window.dispatchEvent(new Event("pagehide"));
    return JSON.parse(localStorage.getItem("little-god-v1"));
  });
async function cast(page, name, previous) {
  await page.locator("nav").getByRole("button", { name, exact: true }).tap();
  await expect(page.locator("nav .active")).toHaveCount(1);
  await page.touchscreen.tap(...land);
  await expect(page.locator("nav .active")).toHaveCount(0);
  const state = await save(page);
  expect(state.casts).toBe(previous + 1);
  return state;
}
async function prepared(page, s) {
  await page.addInitScript(
    (state) => localStorage.setItem("little-god-v1", JSON.stringify(state)),
    s,
  );
}
function countWire(page) {
  const requests = [];
  page.on("request", (r) => {
    if (asset.test(r.url())) requests.push(r.url());
  });
  return requests;
}

// Observe real Rapier body creation, not the game's JS timing or a synthetic spell.
// This extra line in the test-served chunk changes no simulation, rendering or network behaviour.
async function inspectBodies(route) {
  const response = await route.fetch();
  const source = await response.text();
  const exported = /\bexport\s*\{\s*([\w$]+)\s+as\s+default\b/.exec(source);
  expect(exported, "Rapier shares a default export").not.toBeNull();
  const instrumentation = `;globalThis.__qaDebrisBodies=0;{const proto=${exported[1]}.World.prototype;const original=proto.createRigidBody;proto.createRigidBody=function(desc){const body=original.call(this,desc);globalThis.__qaDebrisBodies++;return body;};}`;
  await route.fulfill({
    status: response.status(),
    contentType: "text/javascript",
    body: source + instrumentation,
  });
}

test("Aucun Rapier au titre, pour Pluie ni au premier incendie du Grand Hiver", async ({
  browser,
  baseURL,
}) => {
  const page = await browser.newPage({
    viewport,
    hasTouch: true,
    serviceWorkers: "block",
  });
  const requests = countWire(page);
  try {
    await page.goto(baseURL);
    await expect(page.locator("#new")).toBeEnabled();
    const title = requests.length;
    await page.locator("#new").tap();
    await expect(page.locator("nav")).toBeVisible();
    const village = requests.length;
    const state = await cast(page, "Pluie", 0);
    console.log("REQUÊTES DE DÉBRIS", {
      title,
      village,
      afterRain: requests.length,
      status: await warm(page),
      casts: state.casts,
    });
    expect([title, village, requests.length]).toEqual([0, 0, 0]);
    expect(await warm(page)).toBe("deferred");

    await page.locator("#trials").tap();
    await page.getByRole("button", { name: /Grand Hiver ·/ }).tap();
    await page
      .getByRole("button", { name: "Entrer dans l’hiver", exact: true })
      .tap();
    // The automatic spark of the first fire uses the same base effect as Foudre.
    await expect(
      page
        .locator("#rifts")
        .getByRole("button", { name: "Éteindre", exact: true }),
    ).toBeVisible({ timeout: 65000 });
    console.log("PREMIER INCENDIE DU GRAND HIVER", {
      requests: requests.length,
      status: await warm(page),
    });
    expect(requests).toHaveLength(0);
    expect(await warm(page)).toBe("deferred");
  } finally {
    await page.close();
  }
});

test("La prière débloque et précharge la Foudre, sans rejouer un éclair déjà lancé", async ({
  browser,
  baseURL,
}) => {
  const page = await browser.newPage({
    viewport,
    hasTouch: true,
    serviceWorkers: "block",
  });
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  const requests = countWire(page);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route(asset, async (route) => {
    await gate;
    await inspectBodies(route);
  });
  try {
    const village = create(42);
    Object.assign(village, {
      glory: 25,
      dry: 900,
      energy: 100,
      event: 99999,
      answeredAt: -1000,
    });
    await prepared(page, village);
    await page.goto(baseURL);
    // The title only unlocks after the main chunk and WebGL scene have booted.
    await expect(page.locator("#resume")).toBeEnabled({ timeout: 15_000 });
    expect(requests.length).toBe(0);
    await page.locator("#resume").tap();
    expect(requests.length).toBe(0);
    const departure = page.waitForRequest((r) => asset.test(r.url()));
    const unlocked = await cast(page, "Pluie", 0);
    expect(unlocked.glory).toBeGreaterThanOrEqual(30);
    expect(unlocked.dry).toBe(0);
    await departure;
    expect(requests.length).toBe(1);
    expect(await warm(page)).toBe("loading");
    const struck = await cast(page, "Foudre", 1);
    expect(struck.log.some((entry) => entry.startsWith("Foudre"))).toBe(true);
    expect(struck.energy).toBeLessThan(unlocked.energy - 10);
    expect(
      await page.evaluate(() => globalThis.__qaDebrisBodies),
    ).toBeUndefined();
    await page.locator("#pause").tap();
    await page.screenshot({ path: "captures/foudre-rapier-en-attente.png" });
    release();
    await expect(page.locator("body")).toHaveAttribute("data-physics", "ready");
    await page.evaluate(() => new Promise(requestAnimationFrame));
    const lateBodies = await page.evaluate(() => globalThis.__qaDebrisBodies);
    expect(lateBodies).toBe(0);
    await page.locator("#pause").tap();
    const again = await cast(page, "Foudre", 2);
    expect(again.log.some((entry) => entry.startsWith("Foudre"))).toBe(true);
    const immediateBodies = await page.evaluate(
      () => globalThis.__qaDebrisBodies,
    );
    expect(immediateBodies).toBeGreaterThan(0);
    console.log("FOUDRE RÉSEAU RETENU", {
      lateBodies,
      immediateBodies,
      casts: again.casts,
    });
    expect(requests.length).toBe(1);
    expect(errors).toEqual([]);
  } finally {
    release();
    await page.close();
  }
});

test("Une sauvegarde avancée démarre le chargement à Continuer, même si le réseau échoue", async ({
  browser,
  baseURL,
}) => {
  const page = await browser.newPage({
    viewport,
    hasTouch: true,
    serviceWorkers: "block",
  });
  const requests = countWire(page);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  try {
    await page.route(asset, (route) => route.abort());
    const village = create(42);
    Object.assign(village, { glory: 100, t: 2200, event: 99999 });
    await prepared(page, village);
    await page.goto(baseURL);
    // The title only unlocks after the main chunk and WebGL scene have booted.
    await expect(page.locator("#resume")).toBeEnabled({ timeout: 15_000 });
    expect(requests.length).toBe(0);
    const departure = page.waitForRequest((r) => asset.test(r.url()));
    await page.locator("#resume").tap();
    await departure;
    await expect(page.locator("body")).toHaveAttribute(
      "data-physics",
      "fallback",
    );
    const state = await cast(page, "Météorite", 0);
    expect(state.log.some((e) => e.startsWith("Météorite"))).toBe(true);
    expect(state.energy).toBeLessThan(45);
    expect(requests.length).toBe(1);
    expect(errors).toEqual([]);
  } finally {
    await page.close();
  }
});

test("Les débris se préchargent dans la vraie Nuit des failles, pas au menu des défis", async ({
  browser,
  baseURL,
}) => {
  const page = await browser.newPage({
    viewport,
    hasTouch: true,
    serviceWorkers: "block",
  });
  const requests = countWire(page);
  try {
    await page.goto(baseURL);
    await page.locator("#new").tap();
    await page.locator("#trials").tap();
    await page.getByRole("heading", { name: "Les épreuves divines" }).waitFor();
    expect(requests.length).toBe(0);
    const departure = page.waitForRequest((r) => asset.test(r.url()));
    await page.getByRole("button", { name: /Partie aléatoire/ }).tap();
    await departure;
    await expect(
      page
        .locator("#spells")
        .getByRole("button", { name: "Météorite", exact: true }),
    ).toBeVisible();
    await expect(page.locator("body")).toHaveAttribute("data-physics", "ready");
    expect(requests.length).toBe(1);
  } finally {
    await page.close();
  }
});
