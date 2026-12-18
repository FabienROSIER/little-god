import { expect, test } from "@playwright/test";
import { commerceVictory } from "./fixtures/ascension-victory.mjs";

const campaign = commerceVictory();
for (const [label, width, height] of [
  ["portrait", 320, 568],
  ["paysage", 667, 375],
]) {
  test(
    "Modifier les Réglages sans perdre le focus (" + label + ")",
    async ({ browser, baseURL }, testInfo) => {
      const page = await browser.newPage({
        viewport: { width, height },
        hasTouch: true,
        isMobile: true,
      });
      try {
        await page.addInitScript(
          (saved) =>
            localStorage.setItem("little-god-v1", JSON.stringify(saved)),
          campaign,
        );
        await page.goto(baseURL);
        // Emulate enlarged dialog text while keeping the mobile screen size.
        await page.addStyleTag({
          content: "dialog article, dialog button { font-size: 21px; }",
        });
        const key = (name) => page.keyboard.press(name);
        const resume = page.locator("#resume");
        await expect(resume).toBeEnabled({ timeout: 45000 });
        await resume.press("Enter");
        await page.locator("#pause").press("Space");
        await page.locator("#archipel").press("Enter");
        await page.locator("#report").press("Enter");
        await expect(page.locator("#info h2")).toHaveText(
          "Victoire · Commerce",
        );
        await page.locator("#isle").press("Enter");

        const journal = page.locator("#journal");
        await journal.press("Enter");
        const records = page.getByRole("dialog", { name: "Chroniques" });
        await expect(records).toContainText("Prière exaucée · +8 ferveur");
        await key("Escape");
        await expect(journal).toBeFocused();

        const options = page.locator("#options");
        await key("Shift+Tab");
        await expect(options).toBeFocused();
        await key("Enter");
        const settings = page.getByRole("dialog", { name: "Réglages" });
        const toggle = (name) =>
          settings.getByRole("button", { name, exact: true });
        const article = settings.locator("article");
        const scroll = () => article.evaluate((node) => node.scrollTop);
        await expect(settings.getByRole("heading")).toBeFocused();
        await key("Tab");
        await expect(toggle("Observer sans interface")).toBeFocused();
        await key("Tab");
        await expect(toggle("Son · Actif")).toBeFocused();
        await key("Tab");
        await expect(toggle("Qualité · Auto")).toBeFocused();
        await key("Tab");
        await expect(toggle("Compteur de fluidité · Masqué")).toBeFocused();
        const before = await scroll();
        if (label === "paysage") expect(before).toBeGreaterThan(0);
        await key("Space");
        await expect(page.locator("#fps")).toBeVisible();

        const capture = testInfo.outputPath("reglages-" + label + ".png");
        await page.screenshot({ path: capture });
        await testInfo.attach("Après avoir activé le compteur au clavier", {
          path: capture,
          contentType: "image/png",
        });
        await expect(toggle("Compteur de fluidité · Visible")).toBeFocused();
        expect(await scroll()).toBeGreaterThanOrEqual(before - 20);
        await key("Shift+Tab");
        await expect(toggle("Qualité · Auto")).toBeFocused();
        await key("Space");
        await expect(toggle("Qualité · Éco")).toBeFocused();
        await key("Shift+Tab");
        await expect(toggle("Son · Actif")).toBeFocused();
        await key("Space");
        await expect(toggle("Son · Coupé")).toBeFocused();
        await key("Escape");
        await expect(options).toBeFocused();
        await key("Enter");
        await expect(toggle("Qualité · Éco")).toBeVisible();
        await expect(toggle("Son · Coupé")).toBeVisible();
      } finally {
        await page.close();
      }
    },
  );
}
