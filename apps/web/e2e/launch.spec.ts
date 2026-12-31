import { expect, test, type Page } from "@playwright/test";
import postgres from "postgres";
import { E2E_ENV } from "../playwright.config";
import { GRAPH, ensureConnected, fakeObjects, makeImage, signIn, syncNow } from "./helpers";

// The second test launches the creatives the first one uploads.
test.describe.configure({ mode: "serial" });

/** A Lumen preset on the fake Lumen US account (Canada market, so it never clashes with the presets spec). */
async function ensurePreset(page: Page) {
  // Launches are refused until an owner or admin turns them on for the account.
  await page.goto("/settings");
  const account = page.locator("li", { hasText: "act_200000000000001" });
  const launches = account.getByRole("switch", { name: "Launches enabled for Lumen US" });
  if ((await launches.getAttribute("aria-checked")) !== "true") {
    await launches.click();
    await account.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Guardrails saved for Lumen US.")).toBeVisible();
  }
  await page.goto("/presets");
  if (await page.getByText("CA · en").count()) return;
  await page.getByRole("button", { name: "New preset" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Brand").selectOption({ label: "Lumen" });
  await dialog.getByLabel("Market").fill("CA");
  await dialog.getByLabel("Ad account").selectOption({ label: "Lumen US · act_200000000000001" });
  await dialog.getByLabel("Facebook page").selectOption({ label: "Lumen page" });
  await dialog.getByLabel("Link").fill("https://lumen.example/ca");
  await dialog.getByRole("button", { name: "Save preset" }).click();
  await expect(page.getByText("Preset CA · en saved.")).toBeVisible();
}

test("the builder autosaves, reviews and creates everything paused (week 3 check)", async ({ page }) => {
  test.setTimeout(180_000);
  await signIn(page, "Fahd");
  await ensureConnected(page);
  await ensurePreset(page);

  await page.goto("/launch");
  await page.getByLabel("Preset", { exact: true }).selectOption({ label: "Lumen · CA · en — Lumen US" });
  await page.getByRole("button", { name: "Bulk launch" }).click();
  await page.waitForURL(/\/launch\/[0-9a-f-]{36}$/);
  const draftUrl = page.url();

  // 1. Destination: new campaign, CBO budget.
  await page.getByLabel("Launch name").fill("E2E glow test");
  await page.getByLabel("Daily budget").fill("40");
  await expect(page.getByText("Draft saved")).toBeVisible();

  // 2. Creatives: two stems, one paired 9:16 + 4:5, one vertical only.
  await page.getByRole("button", { name: "Next: Creatives" }).click();
  await page.getByRole("button", { name: "Upload files" }).click();
  const files = [
    { name: "e2eglow_9x16.png", mimeType: "image/png", buffer: await makeImage(page, 1080, 1920, "A916") },
    { name: "e2eglow_4x5.png", mimeType: "image/png", buffer: await makeImage(page, 1080, 1350, "A45") },
    { name: "e2eshine_9x16.png", mimeType: "image/png", buffer: await makeImage(page, 1080, 1920, "B916") },
  ];
  const upload = page.getByRole("dialog");
  await upload.getByLabel("Choose files").setInputFiles(files);
  await expect(upload.getByText("Ready")).toHaveCount(3, { timeout: 30_000 });
  await upload.getByRole("button", { name: "Done" }).click();
  await expect(page.getByRole("row").filter({ hasText: "e2eglow" })).toContainText("9:164:5");
  await expect(page.getByRole("row").filter({ hasText: "e2eshine" })).toContainText("No 4:5 for Feed");
  await page.getByLabel("Angle for e2eglow").fill("glow");
  await page.getByLabel("Angle for e2eshine").fill("shine");

  // 3. Copy.
  await page.getByRole("button", { name: "Next: Copy" }).click();
  await page.getByLabel("Primary text 1").fill("Wake up glowing.");
  await page.getByLabel("Headline 1").fill("Glow serum");
  await page.getByLabel("Primary text for e2eshine").fill("Shine all day.");

  // 4. Structure: one ad set per angle → 2 ad sets.
  await page.getByRole("button", { name: "Next: Structure & naming" }).click();
  await page.getByText("One ad set per angle").click();
  await expect(page.getByTestId("launch-summary")).toHaveText(/2 ads · 2 ad sets · \S*40\.00\/day · created paused/);

  // Autosave: a reload keeps every step.
  await expect(page.getByText("Draft saved")).toBeVisible();
  await page.goto(draftUrl);
  await expect(page.getByLabel("Launch name")).toHaveValue("E2E glow test");
  await expect(page.getByTestId("launch-summary")).toHaveText(/2 ads · 2 ad sets/);

  // 5. Review → Create paused.
  await page.getByRole("button", { name: "Review launch" }).click();
  const tree = page.getByRole("tree", { name: "Objects to create" });
  await expect(tree.getByText("Lumen_CA_glow_1")).toBeVisible();
  await expect(tree.getByText("9:16 → Stories, Reels · 4:5 → Feed")).toBeVisible();
  await expect(tree.getByText("No 4:5 version: Feed will use the vertical file.")).toBeVisible();
  await expect(page.getByRole("figure").filter({ hasText: "Feed" })).toBeVisible();
  await page.getByRole("button", { name: "Create paused" }).click();

  await page.waitForURL(/\/launches\/[0-9a-f-]{36}$/);
  await expect(page.getByTestId("launch-status")).toHaveText("Done", { timeout: 60_000 });
  await expect(page.getByRole("list", { name: "Launch items" }).getByRole("listitem")).toHaveCount(5);

  const objects = await fakeObjects();
  const created = objects.filter((o) => o.name?.startsWith("Lumen_CA") || o.name?.startsWith("e2e"));
  expect(created.filter((o) => o.type === "campaign")).toHaveLength(1);
  expect(created.filter((o) => o.type === "adset")).toHaveLength(2);
  expect(created.filter((o) => o.type === "ad")).toHaveLength(2);
  expect(created.filter((o) => o.type !== "adcreative").map((o) => o.status)).toEqual(Array(5).fill("PAUSED"));

  // A submitted launch can't be edited: the builder sends you to its log.
  await page.goto(draftUrl);
  await page.waitForURL(/\/launches\//);
});

test("the launch log shows Meta's error and fix, retries only failed items, activates and duplicates (week 3 check)", async ({ page }) => {
  test.setTimeout(180_000);
  await signIn(page, "Fahd");
  await page.goto("/launch");
  await page.getByLabel("Preset", { exact: true }).selectOption({ label: "Lumen · CA · en — Lumen US" });
  await page.getByRole("button", { name: "Bulk launch" }).click();
  await page.waitForURL(/\/launch\/[0-9a-f-]{36}$/);
  await page.getByLabel("Launch name").fill("E2E retry test");
  await page.getByLabel("Daily budget").fill("30");

  await page.getByRole("button", { name: "Next: Creatives" }).click();
  await page.getByRole("button", { name: "Pick from library" }).first().click();
  const picker = page.getByRole("dialog");
  await picker.getByLabel("Select e2eglow").check();
  await picker.getByLabel("Select e2eshine").check();
  await picker.getByRole("button", { name: "Add 2 creatives" }).click();
  // Angles were saved to the library by the first test.
  await expect(page.getByLabel("Angle for e2eglow")).toHaveValue("glow");

  await page.getByRole("button", { name: "Next: Copy" }).click();
  await page.getByLabel("Primary text 1").fill("Wake up glowing.");
  await page.getByLabel("Headline 1").fill("Glow serum");
  await expect(page.getByTestId("launch-summary")).toHaveText(/2 ads · 2 ad sets/);
  await expect(page.getByText("Draft saved")).toBeVisible();

  // Meta refuses the first ad set once.
  await fetch(`${GRAPH}/__fake/fail`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ match: "^POST act_200000000000001/adsets$", times: 1, error: { code: 100, message: "Invalid parameter", error_user_title: "Budget too low", error_user_msg: "Your daily budget must be at least $1.00." } }),
  });
  const before = await fakeObjects();
  await page.getByRole("button", { name: "Review launch" }).click();
  await page.getByRole("button", { name: "Create paused" }).click();
  await page.waitForURL(/\/launches\/[0-9a-f-]{36}$/);
  await expect(page.getByTestId("launch-status")).toHaveText("Partial", { timeout: 60_000 });
  const items = page.getByRole("list", { name: "Launch items" });
  await expect(items.getByText("Budget too low")).toBeVisible();
  await expect(items.getByText("Your daily budget must be at least $1.00.")).toBeVisible();
  await expect(items.getByText("Change the highlighted setting and try again.")).toBeVisible();

  await page.getByRole("button", { name: "Retry failed items" }).click();
  await expect(page.getByTestId("launch-status")).toHaveText("Done", { timeout: 60_000 });
  const added = (await fakeObjects()).filter((o) => !before.some((b) => b.id === o.id));
  expect(added.filter((o) => o.type === "campaign")).toHaveLength(1);
  expect(added.filter((o) => o.type === "adset")).toHaveLength(2);
  expect(added.filter((o) => o.type === "ad")).toHaveLength(2);

  await page.getByRole("button", { name: "Activate all" }).click();
  await page.getByRole("dialog").getByRole("button", { name: /Activate all/ }).click();
  await expect(page.getByText("Activated 5 objects.")).toBeVisible();
  const after = await fakeObjects();
  for (const o of added.filter((x) => ["campaign", "adset", "ad"].includes(x.type))) expect(after.find((x) => x.id === o.id)!.status).toBe("ACTIVE");
  await expect(page.getByRole("button", { name: "Activate all" })).toHaveCount(0);

  await page.getByRole("button", { name: "Duplicate" }).click();
  await page.waitForURL(/\/launch\/[0-9a-f-]{36}$/);
  await expect(page.getByLabel("Launch name")).toHaveValue("E2E retry test (copy)");
  await expect(page.getByTestId("launch-summary")).toHaveText(/2 ads · 2 ad sets/);

  await page.goto("/launches");
  await expect(page.getByRole("row", { name: /E2E retry test/ })).toContainText("Done");
  await expect(page.getByRole("row", { name: /E2E glow test/ })).toContainText("Done");
});

test("the Ads Manager-style editor creates a campaign with ad sets and ads, duplicates and publishes paused", async ({ page }) => {
  test.setTimeout(180_000);
  await signIn(page, "Fahd");
  await page.goto("/launch");
  await page.getByLabel("Preset", { exact: true }).selectOption({ label: "Lumen · CA · en — Lumen US" });
  await page.getByRole("button", { name: "Create campaign" }).click();
  await page.waitForURL(/\/create\/[0-9a-f-]{36}$/);
  const editorUrl = page.url();
  const tree = page.getByRole("navigation", { name: "Campaign structure" });

  // Campaign level: name, Advantage+ campaign budget.
  await page.getByRole("textbox", { name: "Campaign name" }).fill("E2E editor campaign");
  await page.getByRole("textbox", { name: "Campaign budget" }).fill("50");
  await expect(page.getByText("Draft saved")).toBeVisible();

  // Ad level: text first, so ads made from the library copy it.
  await tree.getByRole("button", { name: /^Lumen CA ad 1/ }).click();
  await page.getByLabel("Primary text 1").fill("Wake up glowing.");
  await page.getByLabel("Headline 1").fill("Glow serum");

  // Ad set level: one ad per creative from the library.
  await tree.getByRole("button", { name: /^Lumen CA ad set 1/ }).click();
  await page.getByRole("button", { name: "Create ads from library" }).click();
  const picker = page.getByRole("dialog");
  await picker.getByLabel("Select e2eglow").check();
  await picker.getByLabel("Select e2eshine").check();
  await picker.getByRole("button", { name: "Add 2 creatives" }).click();
  await expect(tree.getByRole("button", { name: /^e2eglow/ })).toBeVisible();
  await expect(tree.getByRole("button", { name: /^e2eshine/ })).toBeVisible();

  // Duplicate the ad set with its ads, as in Ads Manager.
  await tree.getByRole("button", { name: "More for Lumen CA ad set 1", exact: true }).click();
  await page.getByRole("menuitem", { name: "Duplicate" }).click();
  await expect(tree.getByRole("button", { name: /^Lumen CA ad set 1 - Copy/ })).toBeVisible();
  await expect(tree.getByRole("button", { name: /^e2eglow/ })).toHaveCount(2);

  // Autosave survives a reload.
  await expect(page.getByText("Draft saved")).toBeVisible();
  await page.goto(editorUrl);
  await expect(tree.getByRole("button", { name: /^Lumen CA ad set 1 - Copy/ })).toBeVisible();
  await expect(page.getByText(/to fix/)).toHaveCount(0);

  const before = new Set((await fakeObjects()).map((o) => o.id));
  await page.getByRole("button", { name: "Publish" }).click();
  await page.waitForURL(/\/launches\/[0-9a-f-]{36}$/);
  await expect(page.getByTestId("launch-status")).toHaveText("Done", { timeout: 90_000 });

  const created = (await fakeObjects()).filter((o) => !before.has(o.id));
  expect(created.filter((o) => o.type === "campaign").map((o) => o.name)).toEqual(["E2E editor campaign"]);
  expect(created.filter((o) => o.type === "adset")).toHaveLength(2);
  expect(created.filter((o) => o.type === "ad")).toHaveLength(4);
  expect(created.filter((o) => ["campaign", "adset", "ad"].includes(o.type)).every((o) => o.status === "PAUSED")).toBe(true);
  expect(String(created.find((o) => o.type === "campaign")?.daily_budget)).toBe("5000");

  // Published: the editor link goes to the log.
  await page.goto(editorUrl);
  await page.waitForURL(/\/launches\//);

  // Edit a live ad's text, like Ads Manager: a new creative is swapped in.
  await page.goto("/ads?level=ads");
  await syncNow(page);
  await page.reload();
  const adRow = page.getByRole("region", { name: "Ads table" }).getByRole("row", { name: /e2eshine/ }).first();
  await adRow.hover();
  await adRow.getByRole("button", { name: "Edit" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Primary text 1")).toHaveValue("Wake up glowing.");
  await dialog.getByLabel("Primary text 1").fill("Glow in 7 days.");
  await dialog.getByRole("button", { name: "Publish changes" }).click();
  await expect(page.getByText(/Meta reviews the new text/)).toBeVisible({ timeout: 30_000 });
  const creatives = (await fakeObjects()).filter((o) => o.type === "adcreative") as unknown as { object_story_spec?: { link_data?: { message?: string } } }[];
  expect(creatives.some((c) => c.object_story_spec?.link_data?.message === "Glow in 7 days.")).toBe(true);
});

test("drafts delete from the list and from the editor, next to the name", async ({ page }) => {
  test.setTimeout(120_000);
  await signIn(page, "Fahd");
  const newDraft = async (name: string) => {
    await page.goto("/launch");
    await page.getByLabel("Preset", { exact: true }).selectOption({ label: "Lumen · CA · en — Lumen US" });
    await page.getByRole("button", { name: "Create campaign" }).click();
    await page.waitForURL(/\/create\/[0-9a-f-]{36}$/);
    await page.getByRole("textbox", { name: "Campaign name" }).fill(name);
    await expect(page.getByText("Draft saved")).toBeVisible();
  };

  // From the editor's top bar.
  await newDraft("E2E delete in editor");
  await page.getByRole("button", { name: "Delete draft E2E delete in editor" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete draft" }).click();
  await page.waitForURL(/\/launch$/);
  await expect(page.getByRole("link", { name: /E2E delete in editor/ })).toHaveCount(0);

  // From the drafts list.
  await newDraft("E2E delete in list");
  await page.goto("/launch");
  await page.getByRole("button", { name: "Delete draft E2E delete in list" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete draft" }).click();
  await expect(page.getByText("Draft deleted")).toBeVisible();
  await expect(page.getByRole("link", { name: /E2E delete in list/ })).toHaveCount(0);
});

test("a launch drops an Advantage+ feature Meta refuses and still creates every ad (stepped runner)", async ({ page }) => {
  test.setTimeout(180_000);
  // The preset turns "Enhance CTA" on, and Meta (the fake) refuses that key, like it refused "music".
  const sql = postgres(E2E_ENV.DATABASE_URL, { max: 1, onnotice: () => {} });
  await sql`update presets set creative_features = creative_features || '{"enhance_cta":"OPT_IN"}'::jsonb where market = 'CA'`;
  await sql.end();
  await fetch(`${GRAPH}/__fake/refuse-feature`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ key: "enhance_cta" }) });

  await signIn(page, "Fahd");
  await page.goto("/launch");
  await page.getByLabel("Preset", { exact: true }).selectOption({ label: "Lumen · CA · en — Lumen US" });
  await page.getByRole("button", { name: "Bulk launch" }).click();
  await page.waitForURL(/\/launch\/[0-9a-f-]{36}$/);
  await page.getByLabel("Launch name").fill("E2E refused feature");
  await page.getByLabel("Daily budget").fill("30");
  await page.getByRole("button", { name: "Next: Creatives" }).click();
  await page.getByRole("button", { name: "Pick from library" }).first().click();
  await page.getByRole("dialog").getByLabel("Select e2eglow").check();
  await page.getByRole("dialog").getByRole("button", { name: "Add 1 creative" }).click();
  await page.getByRole("button", { name: "Next: Copy" }).click();
  await page.getByLabel("Primary text 1").fill("Wake up glowing.");
  await expect(page.getByText("Draft saved")).toBeVisible();
  const before = new Set((await fakeObjects()).map((o) => o.id));
  await page.getByRole("button", { name: "Review launch" }).click();
  await page.getByRole("button", { name: "Create paused" }).click();
  await page.waitForURL(/\/launches\/[0-9a-f-]{36}$/);
  await expect(page.getByTestId("launch-status")).toHaveText("Done", { timeout: 60_000 });

  const creatives = (await fakeObjects()).filter((o) => !before.has(o.id) && o.type === "adcreative") as unknown as { degrees_of_freedom_spec?: { creative_features_spec?: Record<string, unknown> } }[];
  expect(creatives).toHaveLength(1);
  expect(Object.keys(creatives[0]!.degrees_of_freedom_spec?.creative_features_spec ?? {})).not.toContain("enhance_cta");
});

test("the picker shows the preset's brand first and other brands under All brands, with fresh uploads", async ({ page }) => {
  test.setTimeout(150_000);
  await signIn(page, "Fahd");
  // Open the editor first, then upload in the library (like another tab): the picker must still see it.
  await page.goto("/launch");
  await page.getByLabel("Preset", { exact: true }).selectOption({ label: "Lumen · CA · en — Lumen US" });
  await page.getByRole("button", { name: "Create campaign" }).click();
  await page.waitForURL(/\/create\/[0-9a-f-]{36}$/);
  const editorUrl = page.url();

  await page.goto("/creatives");
  await page.getByRole("button", { name: "Upload" }).first().click();
  const upload = page.getByRole("dialog");
  await upload.getByLabel("Brand").selectOption({ label: "Arbor" });
  await upload.getByLabel("Choose files").setInputFiles([{ name: "arborhero_4x5.png", mimeType: "image/png", buffer: await makeImage(page, 1080, 1350, "AR") }]);
  await expect(upload.getByText("Ready")).toHaveCount(1, { timeout: 30_000 });
  await upload.getByRole("button", { name: "Done" }).click();

  await page.goto(editorUrl);
  await page.getByRole("navigation", { name: "Campaign structure" }).getByRole("button", { name: /^Lumen CA ad 1/ }).click();
  await page.getByRole("button", { name: "Choose media" }).click();
  const picker = page.getByRole("dialog");
  await expect(picker.getByLabel("Select e2eglow")).toBeVisible();
  await expect(picker.getByLabel("Select arborhero")).toHaveCount(0);
  await picker.getByLabel(/All brands/).check();
  await expect(picker.getByLabel("Select arborhero")).toBeVisible();
  await expect(picker.getByText("Arbor", { exact: true }).first()).toBeVisible();
});

test("Create ad set on a campaign opens the editor with that campaign and publishes into it", async ({ page }) => {
  test.setTimeout(180_000);
  await signIn(page, "Fahd");
  await page.goto("/ads");
  await syncNow(page);
  await page.reload();
  const row = page.getByRole("region", { name: "Ads table" }).getByRole("row", { name: /Lumen_US_Prospecting/ }).first();
  await row.hover();
  await row.getByRole("button", { name: "Create ad set" }).click();
  // Several presets can use this ad account: pick the CA one when asked.
  await pickPresetIfAsked(page);
  await expect(page.getByLabel("Choose campaign")).toHaveValue(/.+/);
  await expect(page.getByText("Advantage+ campaign budget (set on the campaign)")).toBeVisible();

  const tree = page.getByRole("navigation", { name: "Campaign structure" });
  await tree.getByRole("button", { name: /^Lumen CA ad 1/ }).click();
  await page.getByRole("button", { name: "Choose media" }).click();
  await page.getByRole("dialog").getByLabel("Select e2eglow").check();
  await page.getByRole("dialog").getByRole("button", { name: "Add 1 creative" }).click();
  await page.getByLabel("Primary text 1").fill("Into the existing campaign.");
  await expect(page.getByText("Draft saved")).toBeVisible();

  const before = new Set((await fakeObjects()).map((o) => o.id));
  await page.getByRole("button", { name: "Publish" }).click();
  await page.waitForURL(/\/launches\/[0-9a-f-]{36}$/);
  await expect(page.getByTestId("launch-status")).toHaveText("Done", { timeout: 90_000 });
  const all = await fakeObjects();
  const created = all.filter((o) => !before.has(o.id));
  expect(created.filter((o) => o.type === "campaign")).toHaveLength(0);
  const campaign = all.find((o) => o.type === "campaign" && o.name === "Lumen_US_Prospecting")!;
  const sets = created.filter((o) => o.type === "adset") as unknown as { campaign_id: string; status: string }[];
  expect(sets.map((s) => [s.campaign_id, s.status])).toEqual([[campaign.id, "PAUSED"]]);
});

/** Create ad set goes straight to the editor, or first asks for a preset when several fit the account. */
async function pickPresetIfAsked(page: Page) {
  const pick = page.getByRole("dialog").filter({ hasText: /Create ad( set)? in/ });
  const editor = /\/create\/[0-9a-f-]{36}$/;
  await Promise.race([page.waitForURL(editor), pick.waitFor()]);
  if (await pick.isVisible()) {
    await pick.getByLabel("Preset").selectOption({ label: "Lumen · CA · en" });
    await pick.getByRole("button", { name: /^Create ad( set)?$/ }).click();
  }
  await page.waitForURL(editor);
}

test("on the Ad sets tab with one campaign selected, Create adds an ad set to that campaign", async ({ page }) => {
  await signIn(page, "Fahd");
  await ensurePreset(page);
  await page.goto("/ads");
  await syncNow(page);
  await page.reload();
  await page.getByRole("region", { name: "Ads table" }).getByRole("button", { name: "Lumen_US_Prospecting", exact: true }).click();
  await expect(page.getByText("1 campaign selected")).toBeVisible();
  await page.getByRole("button", { name: "Create ad set", exact: true }).click();
  await pickPresetIfAsked(page);
  await expect(page.getByLabel("Choose campaign").locator("option:checked")).toHaveText(/Lumen_US_Prospecting/);
});

test("Create ad in a live ad set, using an existing post (Ads Manager's Use existing post)", async ({ page }) => {
  test.setTimeout(180_000);
  await signIn(page, "Fahd");
  await ensurePreset(page);
  await page.goto("/ads");
  await syncNow(page);
  await page.reload();
  const table = page.getByRole("region", { name: "Ads table" });
  await table.getByRole("button", { name: "Lumen_US_Prospecting", exact: true }).click();
  await table.getByRole("button", { name: "Lumen_US_glow_1", exact: true }).click();
  await expect(page).toHaveURL(/level=ads/);
  await page.getByRole("button", { name: "Create ad", exact: true }).click();
  await pickPresetIfAsked(page);

  // Opens on the new ad; the ad set is the live one and keeps its settings.
  const tree = page.getByRole("navigation", { name: "Campaign structure" });
  await expect(tree.getByText("Existing")).toBeVisible();
  await page.getByText("Use existing post").click();
  const postId = page.getByLabel("Post ID");
  await postId.fill("https://www.facebook.com/share/p/1AbCdEf/");
  await expect(page.locator("#post-id-status")).toContainText("This link doesn't show the post's ID");
  await postId.fill("https://www.facebook.com/300000000000001/posts/987654321098765/");
  await expect(page.locator("#post-id-status")).toHaveText("Post ID 300000000000001_987654321098765");
  await expect(page.getByText("Draft saved")).toBeVisible();

  const before = new Set((await fakeObjects()).map((o) => o.id));
  await page.getByRole("button", { name: "Publish" }).click();
  await page.waitForURL(/\/launches\/[0-9a-f-]{36}$/);
  await expect(page.getByTestId("launch-status")).toHaveText("Done", { timeout: 90_000 });
  const all = (await fakeObjects()) as unknown as { id: string; type: string; name?: string; status?: string; adset_id?: string; object_story_id?: string; creative?: { id: string } }[];
  const created = all.filter((o) => !before.has(o.id));
  expect(created.filter((o) => o.type === "campaign" || o.type === "adset")).toHaveLength(0);
  const liveSet = all.find((o) => o.type === "adset" && o.name === "Lumen_US_glow_1")!;
  const ad = created.find((o) => o.type === "ad")!;
  expect(ad).toMatchObject({ adset_id: liveSet.id, status: "PAUSED" });
  expect(all.find((o) => o.id === ad.creative?.id)?.object_story_id).toBe("300000000000001_987654321098765");
});

test("the bulk launcher takes existing posts by Post ID", async ({ page }) => {
  test.setTimeout(120_000);
  await signIn(page, "Fahd");
  await ensurePreset(page);
  await page.goto("/launch");
  await page.getByLabel("Preset", { exact: true }).selectOption({ label: "Lumen · CA · en — Lumen US" });
  await page.getByRole("button", { name: "Bulk launch" }).click();
  await page.waitForURL(/\/launch\/[0-9a-f-]{36}$/);
  await page.getByLabel("Daily budget").fill("20");
  await page.getByRole("button", { name: "Next: Creatives" }).click();
  await page.getByRole("button", { name: "Use existing posts" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Post IDs").fill("111111111111111\nfacebook.com/pfbid0abc");
  await expect(dialog.getByRole("button", { name: /^Add/ })).toBeDisabled();
  await dialog.getByLabel("Post IDs").fill("111111111111111\nhttps://www.facebook.com/300000000000001/posts/222222222222222");
  await dialog.getByRole("button", { name: "Add 2 posts" }).click();
  await expect(page.getByRole("row").filter({ hasText: "Existing post" })).toHaveCount(2);

  await page.getByRole("button", { name: "Next: Copy" }).click();
  await expect(page.getByText("2 ads use existing posts")).toBeVisible();
  await page.getByRole("button", { name: "Next: Structure & naming" }).click();
  await page.getByRole("button", { name: "Review launch" }).click();
  const tree = page.getByRole("tree", { name: "Objects to create" });
  await expect(tree.getByText("Post 111111111111111 · its own text, link and button")).toBeVisible();
  await expect(page.getByRole("link", { name: "Open the post on Facebook" })).toHaveAttribute("href", "https://www.facebook.com/111111111111111");
});

test("a Flexible ad puts several creatives into one ad, with every enhancement off", async ({ page }) => {
  test.setTimeout(180_000);
  await signIn(page, "Fahd");
  await page.goto("/launch");
  await page.getByLabel("Preset", { exact: true }).selectOption({ label: "Lumen · CA · en — Lumen US" });
  await page.getByRole("button", { name: "Create campaign" }).click();
  await page.waitForURL(/\/create\/[0-9a-f-]{36}$/);
  const tree = page.getByRole("navigation", { name: "Campaign structure" });
  await page.getByRole("textbox", { name: "Campaign name" }).fill("E2E flexible campaign");
  await page.getByRole("textbox", { name: "Campaign budget" }).fill("30");

  await tree.getByRole("button", { name: /^Lumen CA ad 1/ }).click();
  await page.locator("label", { hasText: /^Flexible$/ }).click();
  await expect(page.getByRole("radio", { name: "Flexible" })).toBeChecked();
  await expect(page.getByText(/Up to 10 images and videos in one ad/)).toBeVisible();
  await page.getByRole("button", { name: "Add media" }).click();
  const picker = page.getByRole("dialog");
  await picker.getByLabel("Select e2eglow").check();
  await picker.getByLabel("Select e2eshine").check();
  await picker.getByRole("button", { name: "Add 2 creatives" }).click();
  await expect(page.getByRole("list", { name: "Media in this ad" }).getByRole("listitem")).toHaveCount(3);
  await expect(tree.getByText("Flexible", { exact: true })).toBeVisible();
  await page.getByLabel("Primary text 1").fill("Wake up glowing.");
  await page.getByLabel("Headline 1").fill("Glow serum");
  await expect(page.getByText("Draft saved")).toBeVisible();
  await expect(page.getByText(/to fix/)).toHaveCount(0);

  const before = new Set((await fakeObjects()).map((o) => o.id));
  await page.getByRole("button", { name: "Publish" }).click();
  await page.waitForURL(/\/launches\/[0-9a-f-]{36}$/);
  await expect(page.getByTestId("launch-status")).toHaveText("Done", { timeout: 90_000 });
  const created = (await fakeObjects()).filter((o) => !before.has(o.id));
  const ads = created.filter((o) => o.type === "ad");
  expect(ads).toHaveLength(1);
  const group = (ads[0] as unknown as { creative_asset_groups_spec: { groups: { images: unknown[]; texts: unknown[] }[] } }).creative_asset_groups_spec.groups[0]!;
  expect(group.images).toHaveLength(3);
  const creative = created.find((o) => o.type === "adcreative") as unknown as { contextual_multi_ads: unknown; degrees_of_freedom_spec: { creative_features_spec: Record<string, { enroll_status: string }> } };
  expect(creative.contextual_multi_ads).toEqual({ enroll_status: "OPT_OUT" });
  expect(creative.degrees_of_freedom_spec.creative_features_spec.site_extensions).toEqual({ enroll_status: "OPT_OUT" });
  expect(Object.values(creative.degrees_of_freedom_spec.creative_features_spec).every((f) => f.enroll_status === "OPT_OUT")).toBe(true);
});

test("the bulk launcher combines creatives into one Flexible ad and splits it back", async ({ page }) => {
  test.setTimeout(120_000);
  await signIn(page, "Fahd");
  await page.goto("/launch");
  await page.getByLabel("Preset", { exact: true }).selectOption({ label: "Lumen · CA · en — Lumen US" });
  await page.getByRole("button", { name: "Bulk launch" }).click();
  await page.waitForURL(/\/launch\/[0-9a-f-]{36}$/);
  await page.getByLabel("Daily budget").fill("20");
  await page.getByRole("button", { name: "Next: Creatives" }).click();
  await page.getByRole("button", { name: "Pick from library" }).first().click();
  const picker = page.getByRole("dialog");
  await picker.getByLabel("Select e2eglow").check();
  await picker.getByLabel("Select e2eshine").check();
  await picker.getByRole("button", { name: "Add 2 creatives" }).click();

  await page.getByRole("button", { name: "Make a Flexible ad" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Include e2eglow").check();
  await dialog.getByLabel("Include e2eshine").check();
  await expect(dialog.getByText("2 creatives, 3 files in one ad.")).toBeVisible();
  await dialog.getByRole("button", { name: "Combine into one ad" }).click();
  const row = page.getByRole("row").filter({ hasText: "3 options in one ad" });
  await expect(row).toHaveCount(1);

  await page.getByRole("button", { name: "Next: Copy" }).click();
  await page.getByRole("button", { name: "Next: Structure & naming" }).click();
  await page.getByRole("button", { name: "Review launch" }).click();
  await expect(page.getByRole("tree", { name: "Objects to create" }).getByText(/Flexible · 3 options/)).toBeVisible();

  await page.getByRole("navigation", { name: "Launch steps" }).getByRole("button", { name: /Creatives/ }).click();
  await page.getByRole("button", { name: "Split Flexible into single ads" }).click();
  await expect(page.getByRole("row").filter({ hasText: "e2eglow" })).toHaveCount(1);
  await expect(page.getByRole("row").filter({ hasText: "e2eshine" })).toHaveCount(1);
});
