import { expect, test } from "@playwright/test";
import { ensureConnected, fakeObjects, signIn, syncNow } from "./helpers";

test.beforeEach(async ({ page }) => {
  await signIn(page, "Fahd");
  await ensureConnected(page);
  await page.goto("/ads");
  await syncNow(page);
  await page.reload();
});

test("campaigns sync and selecting one filters the ad sets", async ({ page }) => {
  const table = page.getByRole("region", { name: "Ads table" });
  await expect(table.getByRole("button", { name: "Lumen_US_Prospecting", exact: true })).toBeVisible();
  await expect(page.locator("tfoot")).toContainText("Total · 6 rows");
  await table.getByRole("checkbox", { name: "Select Lumen_US_Prospecting" }).check();
  await expect(page).toHaveURL(/campaigns=/);
  await page.getByRole("link", { name: /^Ad sets/ }).click();
  await expect(page).toHaveURL(/level=adsets/);
  await expect(page.getByText("1 campaign selected")).toBeVisible();
  await expect(page.locator("tfoot")).toContainText("Total · 2 rows");
});

test("a tab clicked right after ticking a campaign keeps the selection", async ({ page }) => {
  const table = page.getByRole("region", { name: "Ads table" });
  await table.getByRole("checkbox", { name: "Select Lumen_US_Prospecting" }).check();
  // No wait for the URL: the tab link must already carry the selection.
  await page.getByRole("link", { name: /^Ad sets/ }).click();
  await expect(page).toHaveURL(/level=adsets/);
  await expect(page.locator("tfoot")).toContainText("Total · 2 rows");
});

test("clicking a campaign name opens its ad sets, and an ad set name its ads, like Ads Manager", async ({ page }) => {
  const table = page.getByRole("region", { name: "Ads table" });
  await table.getByRole("button", { name: "Lumen_US_Prospecting", exact: true }).click();
  await expect(page).toHaveURL(/level=adsets/);
  await expect(page.getByText("1 campaign selected")).toBeVisible();
  await expect(page.locator("tfoot")).toContainText("Total · 2 rows");
  await expect(table.getByRole("button", { name: "Lumen_US_glow_1", exact: true })).toBeVisible();
  await expect(table.getByRole("button", { name: "Lumen_US_glow_3", exact: true })).toHaveCount(0);

  await table.getByRole("button", { name: "Lumen_US_glow_1", exact: true }).click();
  await expect(page).toHaveURL(/level=ads/);
  await expect(page.getByText("1 ad set selected")).toBeVisible();
  await expect(page.locator("tfoot")).toContainText("Total · 3 rows");
});

test("pausing applies at once with undo, and is logged", async ({ page }) => {
  await page.goto("/ads?level=ads");
  const toggle = page.getByRole("switch", { name: /^Pause hook1_ugc_1/ }).first();
  await toggle.click();
  await expect(page.getByText(/^Paused hook1_ugc_1/)).toBeVisible();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByText("Activated 1 item.")).toBeVisible();
});

test("activation confirms with the budget it releases", async ({ page }) => {
  const campaign = page.getByRole("switch", { name: "Pause Lumen_US_Scaling" });
  await campaign.click();
  await expect(page.getByText("Paused Lumen_US_Scaling")).toBeVisible();
  await page.getByRole("switch", { name: "Activate Lumen_US_Scaling" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText(/Releases \$400\.00\/day/)).toBeVisible();
  await dialog.getByRole("button", { name: /^Activate/ }).click();
  await expect(page.getByText("Activated 1 item.")).toBeVisible();
});

test("inline budget edit updates Meta and shows the account total", async ({ page }) => {
  await page.getByRole("button", { name: /^Edit budget for Lumen_US_Prospecting/ }).click();
  await page.getByRole("button", { name: "+10%" }).click();
  await expect(page.getByText(/Account daily total/)).toBeVisible();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Budget updated for Lumen_US_Prospecting.")).toBeVisible();
  const campaign = (await fakeObjects()).find((o) => o.type === "campaign" && o.name === "Lumen_US_Prospecting");
  expect(Number(campaign?.daily_budget)).toBe(16500);
});

test("the detail drawer shows KPIs, settings and history", async ({ page }) => {
  const row = page.getByRole("region", { name: "Ads table" }).getByRole("row", { name: /Lumen_US_Prospecting/ }).first();
  await row.hover();
  await row.getByRole("button", { name: "Open details" }).click();
  const drawer = page.getByRole("dialog");
  await expect(drawer.getByText("Hook rate")).toBeVisible();
  await expect(drawer.getByText("Daily spend · ROAS")).toBeVisible();
  await drawer.getByRole("tab", { name: "Settings" }).click();
  await expect(drawer.getByText("OUTCOME SALES")).toBeVisible();
  await drawer.getByRole("tab", { name: "History" }).click();
  await expect(drawer.getByText(/update budget/)).toBeVisible();
});

test("viewers can read but not toggle", async ({ page }) => {
  await signIn(page, "Lina Viewer");
  await page.goto("/ads");
  await expect(page.getByRole("switch", { name: "Pause Lumen_US_Prospecting" })).toBeDisabled();
});

test("the Ads Manager column set shows results, reach, frequency, settings and funnel steps", async ({ page }) => {
  // The fake Meta account delivers today, so look at today.
  await page.goto("/ads?range=today");
  const table = page.getByRole("region", { name: "Ads table" });
  for (const header of ["Results", "Cost per result", "Amount spent", "Reach", "Frequency", "CPM", "Ends", "Attribution setting", "Bid strategy", "Purchase ROAS", "CPC (link)", "CTR (link)", "Hook rate", "Adds to cart", "Checkouts initiated"]) {
    await expect(table.locator("thead").getByRole("button", { name: header, exact: true })).toBeVisible();
  }
  const row = table.getByRole("row", { name: /Lumen_US_Prospecting/ });
  await expect(row).toContainText("Website purchase");
  await expect(row).toContainText("Ongoing");
  await expect(row).toContainText("Highest volume");
  // Reach comes from Meta for the range; frequency is impressions ÷ reach.
  await expect(row.getByRole("cell").nth(8)).not.toHaveText("—");
  await expect(page.locator("tfoot")).not.toContainText("NaN");
});

test("Duplicate works like Ads Manager: ad sets into the original campaign, an ad into another ad set, all paused", async ({ page }) => {
  await page.goto("/ads?level=adsets");
  const table = page.getByRole("region", { name: "Ads table" });
  await table.getByRole("checkbox", { name: "Select Lumen_UK_glow_1" }).check();
  await page.getByRole("toolbar", { name: "Bulk actions" }).getByRole("button", { name: "Duplicate" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("Duplicate ad set")).toBeVisible();
  await expect(dialog.getByLabel("Original campaign")).toBeChecked();
  await dialog.getByLabel("Number of copies").fill("2");
  await dialog.getByRole("button", { name: "Duplicate" }).click();
  await expect(page.getByText("Created 2 copies, paused.")).toBeVisible({ timeout: 30_000 });
  await expect(table.getByRole("row", { name: /Lumen_UK_glow_1 - Copy/ })).toHaveCount(2);
  const copies = (await fakeObjects()).filter((o) => o.type === "adset" && o.name === "Lumen_UK_glow_1 - Copy");
  expect(copies.map((c) => c.status)).toEqual(["PAUSED", "PAUSED"]);

  await page.goto("/ads?level=ads");
  const ad = table.getByRole("row", { name: /hook2_ugc_2/ }).first();
  await ad.hover();
  await ad.getByRole("button", { name: "Duplicate" }).click();
  await dialog.getByLabel("Existing ad set").check();
  await dialog.getByLabel("Choose ad set").selectOption({ index: 1 });
  await dialog.getByRole("button", { name: "Duplicate" }).click();
  await expect(page.getByText("Created 1 copy, paused.")).toBeVisible({ timeout: 30_000 });
  expect((await fakeObjects()).filter((o) => o.type === "ad" && o.name === "hook2_ugc_2 - Copy" && o.status === "PAUSED").length).toBeGreaterThanOrEqual(1);
});

test("Edit changes an ad set's name, schedule and audience on Meta, logged", async ({ page }) => {
  await page.goto("/ads?level=adsets");
  const table = page.getByRole("region", { name: "Ads table" });
  const row = table.getByRole("row", { name: /Lumen_UK_routine_2/ }).first();
  await row.hover();
  await row.getByRole("button", { name: "Edit" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("Edit ad set")).toBeVisible();
  await dialog.getByLabel("Ad set name").fill("Lumen_UK_routine_2_edited");
  await dialog.getByLabel("Locations").fill("GB, IE");
  await dialog.getByLabel("Minimum age").selectOption("25");
  await dialog.getByRole("button", { name: "Publish changes" }).click();
  await expect(page.getByText("Saved Lumen_UK_routine_2_edited.")).toBeVisible({ timeout: 30_000 });
  await expect(table.getByRole("row", { name: /Lumen_UK_routine_2_edited/ })).toHaveCount(1);
  const live = (await fakeObjects()).find((o) => o.type === "adset" && o.name === "Lumen_UK_routine_2_edited") as unknown as { targeting: { geo_locations: { countries: string[] }; age_min: number } };
  expect(live.targeting.geo_locations.countries).toEqual(["GB", "IE"]);
  expect(live.targeting.age_min).toBe(25);
});

test("an ad's videos play in its Edit window and drawer, with Meta's placement previews", async ({ page }) => {
  await page.goto("/ads?level=ads");
  const table = page.getByRole("region", { name: "Ads table" });
  const row = table.getByRole("row", { name: /hook1_ugc_1/ }).first();
  await row.hover();
  await row.getByRole("button", { name: "Edit" }).click();
  const dialog = page.getByRole("dialog");
  const preview = dialog.getByRole("region", { name: "Ad preview" });
  const video = preview.locator("video");
  await expect(video).toHaveAttribute("src", /\/__fake\/video\/\d+\.mp4/);
  await expect(preview.getByText("Video · 0:02")).toBeVisible();
  // It really plays: Meta's file loads and time moves on.
  await video.evaluate(async (v: HTMLVideoElement) => {
    v.muted = true;
    await v.play();
  });
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime), { timeout: 10_000 }).toBeGreaterThan(0);
  // The form is still there beside it.
  await expect(dialog.getByLabel("Primary text 1")).toHaveValue("Glow in 7 days.");

  await preview.getByRole("tab", { name: "Meta's preview" }).click();
  await expect(preview.locator('iframe[title="Meta\'s Facebook Feed preview"]')).toHaveAttribute("src", /format=MOBILE_FEED_STANDARD/);
  await preview.getByLabel("Placement").selectOption({ label: "Instagram Stories" });
  await expect(preview.locator('iframe[title="Meta\'s Instagram Stories preview"]')).toHaveAttribute("src", /format=INSTAGRAM_STORY/);
  await dialog.getByRole("button", { name: "Cancel" }).click();

  // Two size versions: pick which one plays.
  const two = table.getByRole("row", { name: /hook2_ugc_2/ }).first();
  await two.hover();
  await two.getByRole("button", { name: "Edit" }).click();
  await expect(preview.getByRole("tab", { name: "Videos (2)" })).toBeVisible();
  const first = await video.getAttribute("src");
  await preview.getByRole("button", { name: "Play video 2" }).click();
  await expect(preview.getByRole("button", { name: "Play video 2" })).toHaveAttribute("aria-pressed", "true");
  await expect(preview.getByText("Video 2 · 2 of 2 · 0:02")).toBeVisible();
  expect(await video.getAttribute("src")).not.toBe(first);
  await dialog.getByRole("button", { name: "Cancel" }).click();

  // The ad's drawer plays it too.
  await table.getByRole("button", { name: "hook1_ugc_1", exact: true }).first().click();
  await page.getByRole("tab", { name: "Creative" }).click();
  await expect(page.getByRole("dialog").getByRole("region", { name: "Ad preview" }).locator("video")).toHaveAttribute("src", /\/__fake\/video\//);
});

test("Delete works like Ads Manager: confirms, deletes on Meta with its children, and leaves the table", async ({ page }) => {
  await page.goto("/ads?level=adsets");
  const table = page.getByRole("region", { name: "Ads table" });
  const row = table.getByRole("row", { name: /Lumen_UK_routine_4/ }).first();
  await row.hover();
  await row.getByRole("button", { name: "Delete" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText(/Their ads are deleted too/)).toBeVisible();
  await dialog.getByRole("button", { name: "Delete ad set" }).click();
  await expect(page.getByText("Deleted 1 item.")).toBeVisible({ timeout: 30_000 });
  await expect(table.getByRole("row", { name: /Lumen_UK_routine_4/ })).toHaveCount(0);
  const objects = await fakeObjects();
  const set = objects.find((o) => o.type === "adset" && o.name === "Lumen_UK_routine_4")!;
  expect(set.status).toBe("DELETED");
  expect(objects.filter((o) => o.type === "ad" && (o as unknown as { adset_id: string }).adset_id === set.id).every((o) => o.status === "DELETED")).toBe(true);

  // Bulk: select a campaign and delete it from the selection bar.
  await page.goto("/ads");
  await table.getByRole("checkbox", { name: "Select Lumen_UK_Scaling" }).check();
  await page.getByRole("toolbar", { name: "Bulk actions" }).getByRole("button", { name: "Delete" }).click();
  await expect(page.getByRole("dialog").getByText(/Their ad sets and ads are deleted too/)).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Delete campaign" }).click();
  await expect(table.getByRole("button", { name: "Lumen_UK_Scaling", exact: true })).toHaveCount(0, { timeout: 30_000 });
});

test("Duplicate an ad set into a new campaign, like Ads Manager", async ({ page }) => {
  await page.goto("/ads?level=adsets");
  const table = page.getByRole("region", { name: "Ads table" });
  const row = table.getByRole("row", { name: /Lumen_UK_glow_1/ }).first();
  await row.hover();
  await row.getByRole("button", { name: "Duplicate" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("New campaign").check();
  await expect(dialog.getByLabel("New campaign name")).toHaveValue("Lumen_UK_Prospecting - Copy");
  await dialog.getByLabel("New campaign name").fill("Lumen UK scale test");
  await dialog.getByRole("button", { name: "Duplicate" }).click();
  await expect(page.getByText('Created 1 copy in the new campaign "Lumen UK scale test", paused.')).toBeVisible({ timeout: 30_000 });

  const objects = await fakeObjects();
  const campaign = objects.find((o) => o.type === "campaign" && o.name === "Lumen UK scale test")!;
  expect(campaign.status).toBe("PAUSED");
  const sets = objects.filter((o) => o.type === "adset" && (o as unknown as { campaign_id: string }).campaign_id === campaign.id);
  expect(sets.map((s) => [s.name, s.status])).toEqual([["Lumen_UK_glow_1 - Copy", "PAUSED"]]);
});
