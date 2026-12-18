import { expect, test } from "@playwright/test";
import { advance, realm } from "../src/realm.ts";
import { create } from "../src/sim.ts";

test("Le même village explique une pénurie réelle et la révolte qui suit l’abandon", async ({
  browser,
  baseURL,
}) => {
  const town = create(42);
  town.level = 5;
  town.event = town.birth = 99_999;
  town.food = 0;
  const r = realm(town);
  r.next = 99_999;
  const island = r.lands[1];
  Object.assign(island, { owner: 0, pop: 12, route: true, loyalty: 35 });
  realm(town);
  island.town.food = 0;
  island.town.sites = island.town.sites.filter((site) => site.kind !== "Champ");
  for (const p of island.town.people)
    Object.assign(p, { wait: 9999, hunger: 0 });
  advance(town);
  const shortage = structuredClone(town);
  while (r.time < 400) advance(town);
  expect(island.owner).not.toBe(0);
  const revolt = structuredClone(town);

  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  const open = async () => {
    await expect(page.locator("#resume")).toBeEnabled({ timeout: 45000 });
    await page.evaluate(() => {
      document.querySelector("#resume").click();
      document.querySelector("#pause").click();
    });
    await page.locator("#archipel").tap();
    await page.locator("#land-1").tap();
    await expect(page.locator("#info h2")).toHaveText(island.name);
  };
  try {
    await page.addInitScript(
      ({ shortage, revolt }) => {
        const state =
          sessionStorage.getItem("colony-stage") === "revolt"
            ? revolt
            : shortage;
        localStorage.setItem("little-god-v1", JSON.stringify(state));
      },
      { shortage, revolt },
    );
    await page.goto(baseURL);
    await open();
    await expect(
      page.locator("#info .danger").filter({ hasText: "Pénurie" }),
    ).toContainText("rétablissement à 24 vivres");
    await expect(page.locator("#info .stores")).toContainText("0 vivres");
    await page.screenshot({
      path: "captures/premiere-colonie-reellement-a-sec.png",
      animations: "disabled",
    });

    await page.evaluate(() => sessionStorage.setItem("colony-stage", "revolt"));
    await page.setViewportSize({ width: 320, height: 800 });
    await page.reload();
    await open();
    const notice = page.locator("#dispatch");
    await expect(notice).toContainText("Révolte (pénurie)");
    await expect(notice).toContainText("Route fermée");
    expect(
      await notice.evaluate((node) => node.scrollWidth <= node.clientWidth),
    ).toBe(true);
    await expect(page.locator("#info [data-action=supply]")).toHaveCount(0);
    await page.screenshot({
      path: "captures/premiere-colonie-apres-revolte.png",
      animations: "disabled",
    });
    // Chromium's system-ui maps to fonts with different widths across hosts.
    // Use a wider substitute even when the host happens to fit on one line.
    await page.addStyleTag({
      content: '#atlas #dispatch { font-family: "DejaVu Sans", monospace; }',
    });
    for (const viewport of [
      { width: 320, height: 800 },
      { width: 640, height: 360 },
    ]) {
      await page.setViewportSize(viewport);
      await expect(notice).toHaveText(
        "Miel · Révolte (pénurie). Route fermée.",
      );
      const size = await notice.evaluate((node) => ({
        scrollWidth: node.scrollWidth,
        clientWidth: node.clientWidth,
        scrollHeight: node.scrollHeight,
        clientHeight: node.clientHeight,
      }));
      expect(size.scrollWidth, JSON.stringify(size)).toBeLessThanOrEqual(
        size.clientWidth,
      );
      expect(size.scrollHeight, JSON.stringify(size)).toBeLessThanOrEqual(
        size.clientHeight,
      );
    }
    await notice.tap();
    await expect(
      page.getByRole("dialog", { name: "Journal de bord" }),
    ).toContainText("Miel · Révolte (pénurie). Route fermée.");
    expect(errors).toEqual([]);
  } finally {
    await page.close();
  }
});
