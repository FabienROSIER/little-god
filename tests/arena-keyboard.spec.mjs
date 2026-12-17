import { expect, test } from "@playwright/test";
import { create } from "../src/sim.ts";

async function openTrials(browser, baseURL) {
  const page = await browser.newPage({
    viewport: { width: 320, height: 568 },
    hasTouch: true,
    isMobile: true,
  });
  const town = create(42);
  town.wood = 12;
  town.event = 99999;
  await page.addInitScript((saved) => {
    localStorage.setItem("little-god-v1", JSON.stringify(saved));
    localStorage.setItem(
      "little-god-trials-v1",
      JSON.stringify({ dawns: 1, winter: 280, refuge: 0 }),
    );
  }, town);
  await page.goto(baseURL);
  await page.evaluate(() => {
    document.documentElement.style.setProperty(
      "-webkit-text-size-adjust",
      "150%",
    );
  });
  await page.getByRole("button", { name: "Continuer" }).press("Enter");
  await page.locator("#pause").press("Enter");
  await page.locator("#trials").press("Enter");
  return page;
}

test("Tab reste dans le menu Défis et Espace ouvre le Grand Hiver en texte agrandi", async ({
  browser,
  baseURL,
}) => {
  const page = await openTrials(browser, baseURL);
  try {
    await page.keyboard.press("Tab");
    const daily = page.getByRole("button", { name: /^Défi du jour/ });
    await expect(daily).toBeFocused({ timeout: 5000 });
    await page.keyboard.press("Shift+Tab");
    const back = page.getByRole("button", { name: "Retour à l’île" });
    await expect(back).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(daily).toBeFocused();
    for (let i = 0; i < 3; i++) await page.keyboard.press("Tab");
    await expect(
      page.getByRole("button", { name: /Grand Hiver · 280 pts/ }),
    ).toBeFocused();
    await page.keyboard.press("Space");
    await expect(
      page.getByRole("heading", { name: "Le Grand Hiver" }),
    ).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(
      page.getByRole("button", { name: "Retour aux défis" }),
    ).toBeFocused();
    await page.keyboard.press("Space");
    await expect(
      page.getByRole("heading", { name: "Les épreuves divines" }),
    ).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Space");
    await expect(page.locator("#trials")).toBeFocused();
    await expect(page.locator("#arena")).toBeHidden();
  } finally {
    await page.close();
  }
});

test("Espace livre le vrai convoi du Refuge sans suspendre le défi", async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(180000);
  const page = await openTrials(browser, baseURL);
  try {
    const snapshots = () =>
      page.evaluate(() => {
        window.dispatchEvent(new Event("pagehide"));
        return [
          localStorage.getItem("little-god-v1"),
          localStorage.getItem("little-god-trials-v1"),
        ];
      });
    const before = await snapshots();
    await page
      .getByRole("button", { name: /Grand Hiver · 280 pts/ })
      .press("Enter");
    await page
      .getByRole("button", { name: /Refuge du col · 0 pts/ })
      .press("Enter");
    await page.getByRole("button", { name: "Entrer au refuge" }).press("Enter");
    const fire = page.getByRole("button", { name: "Éteindre", exact: true });
    await fire.waitFor({ timeout: 55000 });
    await fire.press("Enter");
    const convoy = page.getByRole("button", {
      name: "Livrer 12 bois au refuge",
    });
    await convoy.waitFor({ timeout: 55000 });
    await convoy.press("Space");
    const score = page.locator("#score");
    await expect(score).toContainText("24 bois", { timeout: 5000 });
    await expect(score).toContainText("Refuge 1/2");
    await expect(page.locator("#curtain")).toBeHidden();
    await expect(convoy).toHaveCount(0);

    await page.locator("#halt").press("Space");
    await expect(
      page.getByRole("heading", { name: "Temps suspendu" }),
    ).toBeFocused();
    await expect(page.locator("#card")).toContainText("1/2 livraisons");
    await page.getByRole("button", { name: "Quitter ce défi" }).press("Space");
    await page.getByRole("button", { name: "Retour à l’île" }).press("Space");
    expect(await snapshots()).toEqual(before);
  } finally {
    await page.close();
  }
});
