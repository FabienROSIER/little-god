import { test, expect } from "@playwright/test";
import { create } from "../src/sim.ts";
import { realm } from "../src/realm.ts";

test("Sans WebGL2, le jeu explique le blocage et ne modifie pas la sauvegarde", async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem("little-god-v1", "sauvegarde intacte");
    const context = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, options) {
      return type.startsWith("webgl")
        ? null
        : context.call(this, type, options);
    };
  });
  await page.goto("./");
  await expect(page.getByRole("alert")).toContainText("WebGL 2");
  await expect(page.getByRole("button", { name: "Réessayer" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Nouvelle partie" }),
  ).not.toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("little-god-v1"))).toBe(
    "sauvegarde intacte",
  );
});

test("Un chargement incomplet propose de recharger sans toucher à la sauvegarde", async ({
  page,
}) => {
  const builtMain = /\/assets\/main-[^/]+\.(?:js|css)(?:\?|$)/;
  const blocked = new Set();
  await page.addInitScript(() => {
    if (!sessionStorage.getItem("test-boot-prepared")) {
      localStorage.setItem("little-god-v1", "sauvegarde intacte");
      sessionStorage.setItem("test-boot-prepared", "1");
    }
  });
  const inject = (route) => {
    blocked.add(new URL(route.request().url()).pathname);
    return route.fulfill({ status: 404, body: "Ancienne ressource absente" });
  };
  const pageErrors = [];
  let navigations = 0;
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("request", (request) => {
    if (request.isNavigationRequest() && request.frame() === page.mainFrame())
      navigations++;
  });

  await page.route(builtMain, inject);
  await page.goto("./");
  await expect(page.getByRole("alert")).toContainText("jeu n’a pas fini");
  await expect(page.getByRole("alert")).not.toContainText("WebGL");
  await expect
    .poll(() => [...blocked].map((path) => path.split(".").at(-1)).sort())
    .toEqual(["css", "js"]);
  const retry = page.getByRole("button", { name: "Recharger la page" });
  await expect(retry).toBeVisible();
  expect(navigations).toBe(1);
  expect(await page.evaluate(() => localStorage.getItem("little-god-v1"))).toBe(
    "sauvegarde intacte",
  );
  expect(pageErrors).toEqual([]);

  await page.unroute(builtMain, inject);
  await retry.click();
  await expect(
    page.getByRole("button", { name: "Nouvelle partie" }),
  ).toBeEnabled();
  expect(navigations).toBe(2);
  expect(pageErrors).toEqual([]);
});

test("Sur téléphone, une sauvegarde précédente garde un objectif et des conseils après 35 s", async ({
  browser,
  baseURL,
}) => {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
  });
  const old = create(42);
  old.t = 400;
  old.tutorial = 0;
  await page.addInitScript(
    (s) => localStorage.setItem("little-god-v1", JSON.stringify(s)),
    old,
  );
  await page.goto(baseURL);
  await page.getByRole("button", { name: "Continuer" }).tap();
  await expect(page.locator("#hint")).toContainText("Pouvoir");
  await page.locator("#hint").tap();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Maisons achevées : 2 / 3");
  await expect(dialog).toContainText("Les habitants construisent seuls");
  await expect(
    dialog.getByRole("button", { name: "Masquer les conseils" }),
  ).toBeVisible();
  await dialog.getByRole("button", { name: "Masquer les conseils" }).tap();
  await expect(page.locator("#hint")).toContainText("2/3 maisons");
});

test("Au port, la première expédition est visible et la suggestion ne dépense rien", async ({
  page,
}) => {
  const city = create(42);
  city.level = 3;
  city.wood = city.food = 25;
  city.event = 99999;
  realm(city);
  await page.addInitScript(
    (s) => localStorage.setItem("little-god-v1", JSON.stringify(s)),
    city,
  );
  await page.goto("./");
  await page.getByRole("button", { name: "Continuer" }).click();
  await page.locator("#pause").click();
  await page.locator("#archipel").click();
  await expect(page.locator("#info")).toContainText("Première expédition");
  await expect(page.locator("#info")).toContainText("Une première reconnaissance permet de fonder dès le niveau 3");
  await page.getByRole("button", { name: "Voir une île à explorer" }).click();
  await expect(page.locator("#info")).toContainText("Terre inconnue");
  await expect(
    page.getByRole("button", { name: /Explorer.*4 bois.*4 vivres/ }),
  ).toBeEnabled();
  const state = await page.evaluate(() => {
    window.dispatchEvent(new Event("pagehide"));
    return JSON.parse(localStorage.getItem("little-god-v1"));
  });
  expect(state.wood).toBe(25);
  expect(state.food).toBe(25);
  expect(state.realm.ships).toHaveLength(0);
});

test("En portrait étroit, le village garde l’objectif, une prière lisible et des commandes tactiles", async ({
  browser,
  baseURL,
}) => {
  const page = await browser.newPage({
    viewport: { width: 360, height: 800 },
    hasTouch: true,
  });
  const town = create(42);
  town.food = 25;
  town.event = 99999;
  await page.addInitScript(
    (s) => localStorage.setItem("little-god-v1", JSON.stringify(s)),
    town,
  );
  await page.goto(baseURL);
  await page.getByRole("button", { name: "Continuer" }).tap();
  const prayer = page.locator("#journal");
  await expect(prayer).toContainText("Faire pousser des arbres");
  await expect(prayer).toContainText("Plantes");
  expect(
    await prayer.evaluate((el) => {
      const text = document.createRange();
      text.selectNodeContents(el);
      const box = el.getBoundingClientRect();
      const right = document
        .querySelector("#archipel")
        .getBoundingClientRect().left;
      return (
        [...text.getClientRects()].every(
          (part) => part.right <= box.right && part.bottom <= box.bottom,
        ) && box.right <= right
      );
    }),
  ).toBe(true);
  await expect(page.locator("#village")).toContainText("2/3 maisons");
  for (const id of ["#pause", "#speed", "#options"]) {
    const box = await page.locator(id).boundingBox();
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
  }
  await page.getByRole("button", { name: /Archipel.*niveau 3/ }).tap();
  await expect(page.getByRole("dialog")).toContainText("quatre maisons");
  await page.close();
});
