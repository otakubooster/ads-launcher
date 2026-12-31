import { expect, test } from "@playwright/test";
import { ensureConnected, signIn, syncNow } from "./helpers";

test("a preset passes Test preset; naming, ad set templates and copy work (week 3 check)", async ({ page }) => {
  await signIn(page, "Fahd");
  await ensureConnected(page);
  const row = page.locator("li", { hasText: "act_200000000000001" });
  const launches = row.getByRole("switch", { name: "Launches enabled for Lumen US" });
  if ((await launches.getAttribute("aria-checked")) !== "true") {
    await launches.click();
    await row.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Guardrails saved for Lumen US.")).toBeVisible();
  }

  await page.goto("/presets");
  await page.getByRole("button", { name: "New preset" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Brand").selectOption({ label: "Lumen" });
  await dialog.getByLabel("Market").fill("US");
  await dialog.getByLabel("Ad account").selectOption({ label: "Lumen US · act_200000000000001" });
  await dialog.getByLabel("Facebook page").selectOption({ label: "Lumen page" });
  await dialog.getByLabel("Link").fill("https://lumen.example/us");
  await dialog.getByRole("switch", { name: "Visual touch-ups" }).click();
  await dialog.getByRole("button", { name: "Save preset" }).click();
  await expect(page.getByText("Preset US · en saved.")).toBeVisible();

  const card = page.getByRole("listitem").filter({ hasText: "US · en" });
  await expect(card.getByText("1 creative features on")).toBeVisible();
  await card.getByRole("button", { name: "Test preset" }).click();
  const results = card.getByRole("list", { name: "Test results" });
  for (const line of ["Token permissions", "Ad account", "Launch access", "Facebook page", "Instagram account", "Pixel"]) {
    await expect(results.getByText(line, { exact: true })).toBeVisible();
  }
  await expect(results.locator(".text-red-11")).toHaveCount(0);

  await page.getByRole("tab", { name: "Naming templates" }).click();
  await page.getByLabel("New campaign naming pattern").fill("{brand}_{market}_{date}");
  await expect(page.getByText("Example: Lumen_US_2026-10-30").first()).toBeVisible();
  await page.getByRole("button", { name: "Add template" }).first().click();
  await expect(page.getByText("Naming template saved.")).toBeVisible();

  await page.goto("/ads");
  await syncNow(page);
  await page.goto("/presets");
  await page.getByRole("tab", { name: "Ad set templates" }).click();
  await page.getByRole("button", { name: "Clone from a live ad set" }).click();
  await page.getByRole("dialog").getByRole("option", { name: /Lumen_US_glow_1/ }).click();
  await page.getByRole("button", { name: "Save template" }).click();
  await expect(page.getByText('Saved ad set template "Lumen_US_glow_1".')).toBeVisible();
  await expect(page.getByText("Offsite conversions")).toBeVisible();

  await page.goto("/copy");
  await page.getByRole("button", { name: "New copy set" }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("Name").fill("Glow launch");
  await sheet.getByLabel("Primary text 1", { exact: true }).fill("Wake up glowing.");
  await sheet.getByRole("button", { name: "Add primary text" }).click();
  await sheet.getByLabel("Primary text 2", { exact: true }).fill("One drop, visible glow by morning.");
  await sheet.getByLabel("Headline 1", { exact: true }).fill("Glow serum");
  await sheet.getByRole("button", { name: "Save copy set" }).click();
  await expect(page.getByText('Saved "Glow launch".')).toBeVisible();
  await expect(page.getByRole("row", { name: /Glow launch/ })).toContainText("2 · 1 · 0");

  // Duplicate to another language through its dialog, then delete the copy behind a confirm.
  await page.getByRole("button", { name: "Duplicate Glow launch to another language" }).click();
  await page.getByRole("dialog").getByLabel("Language").fill("fr");
  await page.getByRole("dialog").getByRole("button", { name: "Duplicate" }).click();
  await expect(page.getByText("Duplicated to fr. Translate the texts before launching.")).toBeVisible();
  await page.getByRole("button", { name: "Delete Glow launch (fr)" }).click();
  await page.getByRole("dialog").getByRole("button", { name: /^Delete copy set/ }).click();
  await expect(page.getByRole("row", { name: /Glow launch \(fr\)/ })).toHaveCount(0);
});

test("a brand × market × language preset can exist once per ad account", async ({ page }) => {
  await signIn(page, "Fahd");
  await ensureConnected(page);
  await page.goto("/presets");
  const create = async (account: string, pageName: string) => {
    await page.getByRole("button", { name: "New preset" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Brand").selectOption({ label: "Lumen" });
    await dialog.getByLabel("Market").fill("AU");
    await dialog.getByLabel("Ad account").selectOption({ label: account });
    await dialog.getByLabel("Facebook page").selectOption({ label: pageName });
    await dialog.getByLabel("Link").fill("https://lumen.example/au");
    await dialog.getByRole("button", { name: "Save preset" }).click();
    return dialog;
  };
  await create("Lumen UK · act_200000000000002", "Lumen page");
  await expect(page.getByText("Preset AU · en saved.")).toBeVisible();
  await create("Arbor FR · act_200000000000003", "Arbor page");
  await expect(page.getByText("Preset AU · en saved.").last()).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "AU · en" })).toHaveCount(2);

  const dialog = await create("Lumen UK · act_200000000000002", "Lumen page");
  await expect(dialog.getByText("This preset already exists")).toBeVisible();
  await dialog.getByRole("button", { name: "Cancel" }).click();

  await page.goto("/launch");
  const picker = page.getByLabel("Preset", { exact: true });
  await expect(picker.locator("option", { hasText: "Lumen · AU · en — Lumen UK" })).toHaveCount(1);
  await expect(picker.locator("option", { hasText: "Lumen · AU · en — Arbor FR" })).toHaveCount(1);
});
