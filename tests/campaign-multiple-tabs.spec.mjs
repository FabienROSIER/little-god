import { expect, test } from "@playwright/test";

const key = "little-god-v1";

const read = (page) => page.evaluate((k) => localStorage.getItem(k), key);

async function saveAndQuit(page) {
  await page.locator("#options").tap();
  await page.getByRole("button", { name: "Sauvegarder et quitter" }).tap();
  await expect(page.locator("#resume")).toBeVisible();
}

test.use({
  hasTouch: true,
  isMobile: true,
  viewport: { width: 320, height: 568 },
});

test("deux onglets : l’ancien ne réécrit pas la progression au rechargement", async ({
  page: old,
  context,
}) => {
  await old.goto("./");
  await old.locator("#new").tap();
  await saveAndQuit(old);
  await old.locator("#resume").tap();
  await old.waitForTimeout(600);
  const running = JSON.parse(await read(old)).t;
  await old.locator("#pause").tap();
  const start = JSON.parse(await read(old)).t;
  expect(start).toBeGreaterThan(running);

  const active = await context.newPage();
  await active.goto("./");
  await active.locator("#resume").tap();
  // Let the new tab really simulate the village, not inject localStorage.
  await active.waitForTimeout(3600);
  await expect(
    active.getByRole("dialog", { name: "Partie mise à jour ailleurs" }),
  ).toBeHidden();
  await saveAndQuit(active);
  const latest = await read(active);
  expect(JSON.parse(latest).t).toBeGreaterThan(start + 10);

  await old.bringToFront();
  const conflict = old.getByRole("dialog", {
    name: "Partie mise à jour ailleurs",
  });
  await expect(conflict).toBeVisible();
  await expect(conflict).toHaveAccessibleDescription(/Un autre onglet/);
  const refresh = conflict.getByRole("button", { name: "Recharger la partie" });
  await expect(refresh).toBeInViewport({ ratio: 1 });
  await old.keyboard.press("Escape");
  await expect(conflict).toBeVisible();
  await refresh.tap();
  await expect(old.locator("#resume")).toBeVisible();
  await expect(conflict).toBeHidden();
  expect(await read(old)).toBe(latest);

  await old.locator("#resume").tap();
  await expect(old.locator("nav")).toBeVisible();
  await old.waitForTimeout(500);
  await old.goto("about:blank");
  expect(JSON.parse(await read(active)).t).toBeGreaterThan(
    JSON.parse(latest).t,
  );
  await active.close();
});
