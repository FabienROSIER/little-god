import { expect, test } from "@playwright/test";
import { create, tick } from "../src/sim.ts";

test("Un vrai début de chantier est visible sur 320 px sans bouger le bouton Village", async ({
  browser,
  baseURL,
}) => {
  const town = create(42);
  town.wood = 9;
  town.stone = 4;
  town.event = town.birth = 99999;
  for (let i = 0; i < 4; i++) tick(town);
  const page = await browser.newPage({
    viewport: { width: 320, height: 740 },
    hasTouch: true,
  });
  try {
    await page.addInitScript(
      (s) => localStorage.setItem("little-god-v1", JSON.stringify(s)),
      town,
    );
    await page.goto(baseURL);
    await expect(page.locator("#resume")).toBeEnabled();
    await page.evaluate(() => {
      document.querySelector("#resume").click();
      document.querySelector("#pause").click();
    });
    const village = page.locator("#village");
    const start = await village.boundingBox();
    await expect(village).not.toHaveAttribute("data-construction", "");
    await expect(village.locator("small")).toHaveText("2/3 maisons");
    await page.locator("#pause").tap();
    await expect(village).toHaveAccessibleName(
      /2\/3 maisons · Maison en chantier/,
    );
    await expect(village).toHaveAttribute("data-construction", "");
    const marker = await village.evaluate(
      (e) => getComputedStyle(e, "::after").content,
    );
    expect(marker).toContain("En chantier");
    expect(await village.boundingBox()).toEqual(start);
    await expect(
      page.locator("#stats").getByRole("button", { name: "Bois : 0" }),
    ).toBeVisible();
    await expect(
      page.locator("#stats").getByRole("button", { name: "Pierre : 0" }),
    ).toBeVisible();
    await page.screenshot({ path: "captures/chantier-hud-320.png" });
    await village.tap();
    await expect(page.locator("dialog article")).toContainText(
      /Maison en chantier/i,
    );
  } finally {
    await page.close();
  }
});

test("Le statut du chantier ne masque ni incendie ni pénurie et n’annonce pas une ruine", async ({
  browser,
  baseURL,
}) => {
  const town = create(42);
  town.event = town.birth = 99999;
  town.food = 2;
  town.sites[0].fire = 900;
  town.sites[1].built = 0.1;
  town.sites[1].ruinsUntil = 900;
  const page = await browser.newPage({
    viewport: { width: 320, height: 740 },
    hasTouch: true,
  });
  try {
    await page.addInitScript(
      (s) => localStorage.setItem("little-god-v1", JSON.stringify(s)),
      town,
    );
    await page.goto(baseURL);
    await expect(page.locator("#resume")).toBeEnabled();
    await page.locator("#resume").tap();
    const village = page.locator("#village");
    await expect(page.locator("#journal")).toContainText("Éteindre le feu");
    await expect(page.locator("#stats .stat-low")).toHaveAccessibleName(
      "Vivres : 2",
    );
    await expect(village).not.toHaveAttribute("data-construction", "");
  } finally {
    await page.close();
  }
});

test("Une maison en ruines n’est pas annoncée en chantier dans les fiches", async ({
  browser,
  baseURL,
}) => {
  const town = create(42);
  town.event = town.birth = 99999;
  town.sites[0].fire = 1;
  tick(town);
  const page = await browser.newPage({
    viewport: { width: 320, height: 568 },
    hasTouch: true,
  });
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
    const village = page.locator("#village");
    await expect(village).not.toHaveAttribute("data-construction", "");
    await village.tap();
    const article = page.locator("dialog[open] article");
    await expect(article).not.toContainText(/Maison en chantier/i);
    await page.locator("#close").tap();
    await page.getByRole("button", { name: /^Bois :/ }).tap();
    await expect(article).not.toContainText(/Maison en chantier/i);
    await expect(article).toContainText(
      /Un chantier demande les deux matériaux/,
    );
  } finally {
    await page.close();
  }
});
