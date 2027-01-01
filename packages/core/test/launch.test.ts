import { randomBytes } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { adAccounts, apiUsage, brands, changeLog, creatives, launchItems, launches, metaConnections, presets, users } from "@fahd/db/schema";
import { createTestDb } from "@fahd/db/testing";
import { FAKE_BUSINESS_ID, createFakeGraph } from "@fahd/meta/testing";
import { encryptToken } from "@fahd/shared";
import { EMPTY_DRAFT, buildPlan, type LaunchDraft } from "@fahd/shared/launch-plan";
import { ALL_CREATIVE_FEATURE_KEYS } from "@fahd/shared/meta-options";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { acquireLaunchLease, activateLaunch, cancelLaunch, createLaunchItems, launchResumeState, releaseLaunchLease, resetFailedItems, runLaunch, stalledLaunches, storageFromEnv, syncConnectionAssets } from "../src";

const fake = createFakeGraph();
let db: Awaited<ReturnType<typeof createTestDb>>;
let presetId: string;
let ownerId: string;
const ANGLES = ["glow", "routine", "results", "gift"];
const HOOKS = ["h1", "h2", "h3", "h4", "h5"];
const ctxCreatives: Record<string, { ratio: string | null; kind: "image" | "video"; fileName: string }> = {};
let groups: LaunchDraft["creatives"]["groups"] = [];
let n = 0;
// The spec's 2 writes/s per account would make 40 video uploads take a minute; tests skip the waits.
let fast: { client: import("@fahd/meta").MetaClient; upload: { pollMs: number; sleep: () => Promise<void>; client: import("@fahd/meta").MetaClient } };

async function addVideo(brandId: string, fileName: string, ratio: "9:16" | "4:5") {
  const storagePath = `creatives/${brandId}/${randomBytes(6).toString("hex")}/${fileName}`;
  const full = path.join(process.env.STORAGE_DIR!, storagePath);
  await mkdir(path.dirname(full), { recursive: true });
  const bytes = randomBytes(2048);
  await writeFile(full, bytes);
  const [row] = await db
    .insert(creatives)
    .values({ brandId, fileName, storagePath, kind: "video", width: 1080, height: ratio === "9:16" ? 1920 : 1350, ratio, durationS: 15, sizeBytes: bytes.length, sha256: randomBytes(32).toString("hex"), groupKey: fileName.split("_")[0]! })
    .returning();
  ctxCreatives[row!.id] = { ratio, kind: "video", fileName };
  return row!.id;
}

async function addImage(brandId: string, fileName: string, ratio: "9:16" | "4:5") {
  const storagePath = `creatives/${brandId}/${randomBytes(6).toString("hex")}/${fileName}`;
  const full = path.join(process.env.STORAGE_DIR!, storagePath);
  await mkdir(path.dirname(full), { recursive: true });
  const bytes = randomBytes(4096);
  await writeFile(full, bytes);
  const [row] = await db
    .insert(creatives)
    .values({ brandId, fileName, storagePath, kind: "image", width: 1080, height: ratio === "9:16" ? 1920 : 1350, ratio, sizeBytes: bytes.length, sha256: randomBytes(32).toString("hex"), groupKey: fileName.split("_")[0]! })
    .returning();
  ctxCreatives[row!.id] = { ratio, kind: "image", fileName };
  return row!.id;
}

async function newLaunch(draft: LaunchDraft) {
  const plan = buildPlan(draft, { brand: "Lumen", market: "US", date: `2026-10-${String(++n).padStart(2, "0")}`, currency: "USD", creatives: ctxCreatives });
  const [launch] = await db.insert(launches).values({ name: "test", presetId, createdBy: ownerId, mode: "new_campaign", structure: draft, status: "queued" }).returning();
  await createLaunchItems(db, launch!.id, plan);
  return { launchId: launch!.id, plan };
}

const objects = (type: string) => [...fake.objects.values()].filter((o) => o.type === type);

beforeAll(async () => {
  process.env.META_GRAPH_HOST = await fake.listen();
  process.env.META_APP_SECRET = "s";
  process.env.TOKEN_ENCRYPTION_KEY = randomBytes(32).toString("base64");
  process.env.STORAGE_DRIVER = "local";
  process.env.STORAGE_DIR = mkdtempSync(path.join(tmpdir(), "fahd-launch-"));
  const { createMetaClient, Throttle } = await import("@fahd/meta");
  const client = createMetaClient({ accessToken: "EAAFAKElaunch-tests-token-00000", appSecret: "s", throttle: new Throttle({ sleep: async () => {} }) });
  fast = { client, upload: { pollMs: 1, sleep: async () => {}, client } };
  db = await createTestDb({ minimal: true });
  const enc = encryptToken("EAAFAKElaunch-tests-token-00000");
  const [conn] = await db.insert(metaConnections).values({ businessId: FAKE_BUSINESS_ID, businessName: "x", tokenCiphertext: enc.ciphertext, tokenIv: enc.iv, tokenLast4: enc.last4 }).returning({ id: metaConnections.id });
  await syncConnectionAssets(db, conn!.id);
  const [acc] = await db.update(adAccounts).set({ launchEnabled: true }).where(eq(adAccounts.metaId, "act_200000000000001")).returning();
  const [brand] = await db.select().from(brands).where(eq(brands.name, "Lumen"));
  ownerId = (await db.select().from(users).where(eq(users.role, "owner")))[0]!.id;
  const [p] = await db
    .insert(presets)
    .values({ brandId: brand!.id, market: "US", language: "en", adAccountId: acc!.id, pageId: "300000000000001", instagramUserId: "400000000000001", pixelId: "500000000000001", linkUrl: "https://lumen.example/us", urlTags: "utm_source=facebook&utm_medium=paid&utm_campaign={{campaign.name}}&utm_content={{ad.name}}", creativeFeatures: {} })
    .returning();
  presetId = p!.id;
  for (const angle of ANGLES) {
    for (const hook of HOOKS) {
      const key = `${angle}-${hook}`;
      groups.push({ key, creativeIds: [await addVideo(brand!.id, `${key}_9x16.mp4`, "9:16"), await addVideo(brand!.id, `${key}_4x5.mp4`, "4:5")], angle, hook, format: "ugc" });
    }
  }
});
afterAll(() => fake.close());
beforeEach(() => {
  groups = groups.slice();
});

function draft(): LaunchDraft {
  return {
    ...EMPTY_DRAFT,
    destination: { mode: "new_campaign", budgetType: "adset", dailyBudget: 5000, countries: ["US"] },
    creatives: { groups },
    copy: { primaryTexts: ["Wake up glowing."], headlines: ["Glow serum"], descriptions: [], cta: "SHOP_NOW", link: "https://lumen.example/us", overrides: {} },
    structure: { ...EMPTY_DRAFT.structure, features: { image_touchups: "OPT_IN", text_optimizations: "OPT_OUT" } },
  };
}

describe("runLaunch", () => {
  it("creates 20 ads across 4 ad sets, all paused, with names, placement mapping and UTMs (week 3 check)", async () => {
    const before = { campaigns: objects("campaign").length, adsets: objects("adset").length, ads: objects("ad").length };
    const { launchId, plan } = await newLaunch(draft());
    const result = await runLaunch(db, storageFromEnv(), launchId, fast);
    expect(result).toEqual({ status: "done", created: 45, failed: 0 });

    const campaign = objects("campaign").at(-1)!;
    expect(campaign).toMatchObject({ name: plan.campaign.name, status: "PAUSED", objective: "OUTCOME_SALES" });
    const adsets = objects("adset").slice(before.adsets);
    expect(adsets.map((a) => [a.name, a.status, a.daily_budget])).toEqual(plan.adsets.map((a) => [a.name, "PAUSED", 5000]));
    expect(adsets[0]).toMatchObject({ promoted_object: { pixel_id: "500000000000001", custom_event_type: "PURCHASE" }, targeting: { geo_locations: { countries: ["US"] }, targeting_automation: { advantage_audience: 1 } } });
    const ads = objects("ad").slice(before.ads);
    expect(ads).toHaveLength(20);
    expect(ads.every((a) => a.status === "PAUSED")).toBe(true);
    expect(ads.map((a) => a.name)).toEqual(plan.adsets.flatMap((a) => a.ads.map((ad) => ad.name)));

    const creative = objects("adcreative").at(-1)!;
    expect(creative.url_tags).toBe("utm_source=facebook&utm_medium=paid&utm_campaign={{campaign.name}}&utm_content={{ad.name}}");
    const feed = creative.asset_feed_spec as { videos: { adlabels: { name: string }[] }[]; asset_customization_rules: { customization_spec: { instagram_positions: string[] }; video_label: { name: string } }[] };
    expect(feed.videos.map((v) => v.adlabels[0]!.name)).toEqual(["r916", "r45"]);
    expect(feed.asset_customization_rules.map((r) => [r.video_label.name, r.customization_spec.instagram_positions])).toEqual([
      ["r916", ["story", "reels"]],
      ["r45", ["stream", "explore", "profile_feed"]],
    ]);
    // Every enhancement is sent, off unless a toggle is on; video creatives don't get
    // image-only features (image_touchups), which Meta refuses on videos.
    const spec = (creative.degrees_of_freedom_spec as { creative_features_spec: Record<string, { enroll_status: string }> }).creative_features_spec;
    expect(Object.keys(spec).sort()).toEqual(ALL_CREATIVE_FEATURE_KEYS.filter((k) => !k.startsWith("image_") && k !== "media_type_automation").sort());
    expect(Object.values(spec).every((v) => v.enroll_status === "OPT_OUT")).toBe(true);
    expect(spec.site_extensions).toEqual({ enroll_status: "OPT_OUT" });
    expect(creative.contextual_multi_ads).toEqual({ enroll_status: "OPT_OUT" });
    expect(creative.object_story_spec).toEqual({ page_id: "300000000000001", instagram_user_id: "400000000000001" });
  });

  it("drops an Advantage+ feature Meta refuses and still creates every ad", async () => {
    await fetch(`${process.env.META_GRAPH_HOST}/__fake/refuse-feature`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ key: "enhance_cta" }) });
    const before = objects("adcreative").length;
    const d = draft();
    // "music" was removed from the app's list: an old preset that still has it never sends it.
    d.structure = { ...d.structure, features: { enhance_cta: "OPT_IN", text_optimizations: "OPT_OUT", music: "OPT_IN" } as LaunchDraft["structure"]["features"] };
    const { launchId } = await newLaunch(d);
    const result = await runLaunch(db, storageFromEnv(), launchId, fast);
    expect(result).toMatchObject({ status: "done", failed: 0 });
    const made = objects("adcreative").slice(before);
    expect(made).toHaveLength(20);
    for (const c of made) {
      const spec = (c.degrees_of_freedom_spec as { creative_features_spec: Record<string, { enroll_status: string }> }).creative_features_spec;
      expect(spec.enhance_cta).toBeUndefined();
      expect(spec.music).toBeUndefined();
      expect(spec.text_optimizations).toEqual({ enroll_status: "OPT_OUT" });
      expect(Object.values(spec).every((v) => v.enroll_status === "OPT_OUT")).toBe(true);
    }
  });

  it("finishes partial when an ad set fails, then retries only the failed items without duplicating", async () => {
    const { launchId, plan } = await newLaunch(draft());
    const secondAdset = plan.adsets[1]!.name;
    await fetch(`${process.env.META_GRAPH_HOST}/__fake/fail`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ match: "^POST act_200000000000001/adsets$", times: 1, error: { code: 100, message: "Invalid parameter", error_user_title: "Budget too low", error_user_msg: "Your daily budget must be at least $1.00." } }),
    });
    const first = await runLaunch(db, storageFromEnv(), launchId, fast);
    expect(first.status).toBe("partial");
    const failed = await db.select().from(launchItems).where(eq(launchItems.launchId, launchId));
    const failedAdset = failed.find((i) => i.level === "adset" && i.status === "failed")!;
    expect(failedAdset.errorMessage).toContain("Budget too low\nYour daily budget must be at least $1.00.");
    expect((failedAdset.payload as { name: string }).name).toBe(plan.adsets[0]!.name);
    expect(failed.filter((i) => i.level === "ad" && i.status === "failed")).toHaveLength(5);
    void secondAdset;

    const campaignsBefore = objects("campaign").filter((c) => c.name === plan.campaign.name).length;
    expect(await resetFailedItems(db, launchId)).toBe(11);
    const second = await runLaunch(db, storageFromEnv(), launchId, fast);
    expect(second.status).toBe("done");
    expect(objects("campaign").filter((c) => c.name === plan.campaign.name)).toHaveLength(campaignsBefore);
    const [row] = await db.select().from(launches).where(eq(launches.id, launchId));
    expect(row!.status).toBe("done");
  });

  it("makes new creatives on retry when the first ones were made while the Meta app was in Development mode", async () => {
    const mode = (m: string) => fetch(`${process.env.META_GRAPH_HOST}/__fake/app-mode`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ mode: m }) });
    const small = { ...draft(), creatives: { groups: groups.slice(0, 2) } };
    const { launchId } = await newLaunch(small);
    await mode("development");
    const first = await runLaunch(db, storageFromEnv(), launchId, fast);
    expect(first.status).not.toBe("done");
    const items = await db.select().from(launchItems).where(eq(launchItems.launchId, launchId));
    expect(items.filter((i) => i.level === "ad").every((i) => i.status === "failed" && /development mode/i.test(i.errorMessage ?? ""))).toBe(true);
    const oldCreatives = items.filter((i) => i.level === "creative").map((i) => i.metaId);
    expect(oldCreatives.every(Boolean)).toBe(true);

    // Launches run before this fix left those creatives "done": retry must still replace them.
    await db.update(launchItems).set({ status: "done", errorMessage: null }).where(and(eq(launchItems.launchId, launchId), eq(launchItems.level, "creative")));
    // The app goes Live; retry must not reuse the creatives made in Development mode.
    await mode("live");
    await resetFailedItems(db, launchId);
    const second = await runLaunch(db, storageFromEnv(), launchId, fast);
    expect(second.status).toBe("done");
    const after = await db.select().from(launchItems).where(eq(launchItems.launchId, launchId));
    const newCreatives = after.filter((i) => i.level === "creative").map((i) => i.metaId);
    expect(newCreatives.some((id) => oldCreatives.includes(id))).toBe(false);
    expect(after.filter((i) => i.level === "ad").every((i) => i.status === "done")).toBe(true);
  });

  it("names the advertiser and payer on ad sets that reach the EU (Meta's suggestion, or the preset's)", async () => {
    const small = { ...draft(), destination: { ...draft().destination, countries: ["DE"] }, creatives: { groups: groups.slice(0, 1) } };
    const first = await newLaunch(small);
    expect((await runLaunch(db, storageFromEnv(), first.launchId, fast)).status).toBe("done");
    expect(objects("adset").at(-1)).toMatchObject({ dsa_beneficiary: "Lumen Ltd", dsa_payor: "Lumen Ltd" });

    await db.update(presets).set({ dsaBeneficiary: "Lumen Labs GmbH", dsaPayor: "Lumen Holdings" }).where(eq(presets.id, presetId));
    const second = await newLaunch({ ...small, structure: { ...small.structure } });
    expect((await runLaunch(db, storageFromEnv(), second.launchId, fast)).status).toBe("done");
    expect(objects("adset").at(-1)).toMatchObject({ dsa_beneficiary: "Lumen Labs GmbH", dsa_payor: "Lumen Holdings" });
    await db.update(presets).set({ dsaBeneficiary: null, dsaPayor: null }).where(eq(presets.id, presetId));

    // Outside the EU nothing extra is sent.
    const us = await newLaunch({ ...draft(), creatives: { groups: groups.slice(0, 1) } });
    await runLaunch(db, storageFromEnv(), us.launchId, fast);
    expect(objects("adset").at(-1)!.dsa_beneficiary).toBeUndefined();
  });

  it("cancels a running launch: nothing more is created and it doesn't resume", async () => {
    const { launchId } = await newLaunch({ ...draft(), creatives: { groups: groups.slice(0, 2) } });
    // One short step creates the campaign, then yields.
    const step = await runLaunch(db, storageFromEnv(), launchId, { ...fast, deadline: Date.now() - 1 });
    expect(step.status).toBe("running");
    const before = objects("ad").length;
    const { cancelled } = await cancelLaunch(db, launchId);
    expect(cancelled).toBeGreaterThan(0);
    const [row] = await db.select().from(launches).where(eq(launches.id, launchId));
    expect(["failed", "partial"]).toContain(row!.status);
    expect(await stalledLaunches(db, 0)).not.toContain(launchId);
    // A late step finds nothing to do.
    await runLaunch(db, storageFromEnv(), launchId, fast);
    expect(objects("ad").length).toBe(before);
  });

  it("knows when a stalled launch may resume: not while fresh Meta usage is 75%+", async () => {
    const { launchId } = await newLaunch({ ...draft(), creatives: { groups: groups.slice(0, 1) } });
    await runLaunch(db, storageFromEnv(), launchId, { ...fast, deadline: Date.now() - 1 });
    // No step holds it (idle time 0 for the test).
    await db.update(launches).set({ leaseUntil: null }).where(eq(launches.id, launchId));
    const [p] = await db.select().from(presets).where(eq(presets.id, presetId));
    await db.insert(apiUsage).values({ adAccountId: p!.adAccountId, accUtilPct: 80, recordedAt: new Date() });
    expect(await launchResumeState(db, launchId, { idleSeconds: 0 })).toMatchObject({ stalled: true, usagePct: 80, waitForUsage: true });
    // A newer reading below 75%: it may continue.
    await db.insert(apiUsage).values({ adAccountId: p!.adAccountId, accUtilPct: 40, recordedAt: new Date(Date.now() + 1000) });
    expect(await launchResumeState(db, launchId, { idleSeconds: 0 })).toMatchObject({ stalled: true, usagePct: 40, waitForUsage: false });
    await cancelLaunch(db, launchId);
  });

  describe("image ads with several files", () => {
    const refuse = (at: "creative" | "ad" | null) =>
      fetch(`${process.env.META_GRAPH_HOST}/__fake/refuse-image-asset-feed`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ at }) });
    const imageDraft = async (key: string, ratios: ("9:16" | "4:5")[]) => {
      const [brand] = await db.select().from(brands).where(eq(brands.name, "Lumen"));
      const ids = [];
      for (const [i, r] of ratios.entries()) ids.push(await addImage(brand!.id, `${key}_${i}_${r.replace(":", "x")}.png`, r));
      return { ...draft(), creatives: { groups: [{ key, creativeIds: ids, angle: "img", hook: key, format: "static" }] } };
    };
    const lastCreative = () => objects("adcreative").at(-1) as unknown as { object_story_spec?: { link_data?: { link?: string; image_hash?: string } }; asset_feed_spec?: unknown };

    it("uses the standard single-image format when the files are the same size", async () => {
      const { launchId } = await newLaunch(await imageDraft("same", ["4:5", "4:5"]));
      expect((await runLaunch(db, storageFromEnv(), launchId, fast)).status).toBe("done");
      expect(lastCreative().asset_feed_spec).toBeUndefined();
      expect(lastCreative().object_story_spec?.link_data?.link).toBe("https://lumen.example/us");
    });

    it("falls back to the standard format when Meta refuses the per-placement creative", async () => {
      await refuse("creative");
      const { launchId } = await newLaunch(await imageDraft("pairc", ["9:16", "4:5"]));
      expect((await runLaunch(db, storageFromEnv(), launchId, fast)).status).toBe("done");
      expect(lastCreative().object_story_spec?.link_data?.image_hash).toBeTruthy();
      await refuse(null);
    });

    it("makes a standard creative when Meta refuses the ad, also on Retry for older failures", async () => {
      await refuse("ad");
      const { launchId } = await newLaunch(await imageDraft("paira", ["9:16", "4:5"]));
      expect((await runLaunch(db, storageFromEnv(), launchId, fast)).status).toBe("done");
      const ads = await db.select().from(launchItems).where(and(eq(launchItems.launchId, launchId), eq(launchItems.level, "ad")));
      expect(ads.every((a) => a.status === "done")).toBe(true);
      expect(lastCreative().object_story_spec?.link_data).toBeTruthy();
      await refuse(null);
    });
  });

  it("adopts an object that already exists after an ambiguous attempt instead of creating it twice", async () => {
    const small = { ...draft(), creatives: { groups: groups.slice(0, 1) } };
    const { launchId, plan } = await newLaunch(small);
    const [campaignItem] = await db.select().from(launchItems).where(eq(launchItems.idempotencyKey, `${launchId}:campaign:0`));
    // Meta created the campaign but the response never arrived.
    const { createMetaClient } = await import("@fahd/meta");
    const client = createMetaClient({ accessToken: "EAAFAKEx-0000000000000000000", appSecret: "s" });
    const { id } = await client.post<{ id: string }>("act_200000000000001/campaigns", { name: plan.campaign.name, status: "PAUSED" });
    await db.update(launchItems).set({ attempts: 1 }).where(eq(launchItems.id, campaignItem!.id));
    await db.update(launches).set({ startedAt: new Date(Date.now() - 1000) }).where(eq(launches.id, launchId));
    await runLaunch(db, storageFromEnv(), launchId, fast);
    const [after] = await db.select().from(launchItems).where(eq(launchItems.id, campaignItem!.id));
    expect(after!.metaId).toBe(id);
    expect(objects("campaign").filter((c) => c.name === plan.campaign.name)).toHaveLength(1);
  });

  it("Activate all turns on ads, then new ad sets and the campaign, logging each write", async () => {
    const small = { ...draft(), creatives: { groups: groups.slice(0, 2) } };
    const { launchId } = await newLaunch(small);
    await runLaunch(db, storageFromEnv(), launchId, fast);
    const items = await db.select().from(launchItems).where(eq(launchItems.launchId, launchId));
    const { activated } = await activateLaunch(db, launchId, { actorId: ownerId, source: "ui", client: fast.client, metaAccountId: "act_200000000000001" });
    const created = items.filter((i) => i.level !== "creative");
    expect(activated).toBe(created.length);
    for (const i of created) expect(fake.objects.get(i.metaId!)!.status).toBe("ACTIVE");
    const log = await db.select().from(changeLog).where(eq(changeLog.action, "activate"));
    expect(log.filter((l) => (l.after as { launchId?: string }).launchId === launchId)).toHaveLength(created.length);
  });

  it("Activate all refuses while an item has failed", async () => {
    const small = { ...draft(), creatives: { groups: groups.slice(0, 1) } };
    const { launchId } = await newLaunch(small);
    await db.update(launchItems).set({ status: "failed" }).where(eq(launchItems.idempotencyKey, `${launchId}:campaign:0`));
    await expect(activateLaunch(db, launchId, { actorId: ownerId, source: "ui", client: fast.client, metaAccountId: "act_200000000000001" })).rejects.toThrow(/every item created/);
  });

  it("stops at the kill switch and leaves the rest pending", async () => {
    const { launchId } = await newLaunch({ ...draft(), creatives: { groups: groups.slice(0, 3) } });
    let checks = 0;
    // Media is already in the account; trips after the first ad set: ads never start.
    const result = await runLaunch(db, storageFromEnv(), launchId, { ...fast, shouldStop: async () => ++checks > 1 });
    expect(result.status).toBe("stopped");
    const items = await db.select().from(launchItems).where(eq(launchItems.launchId, launchId));
    expect(items.some((i) => i.status === "pending")).toBe(true);
  });

  it("finishes in short steps (Vercel), checking processing videos between steps, without duplicates", async () => {
    const before = { adsets: objects("adset").length, ads: objects("ad").length };
    // Fresh videos, so this run uploads them and Meta "processes" them between steps.
    const [brand] = await db.select().from(brands).where(eq(brands.name, "Lumen"));
    const fresh = [];
    for (const key of ["step-a", "step-b"]) {
      fresh.push({ key, creativeIds: [await addVideo(brand!.id, `${key}_9x16.mp4`, "9:16"), await addVideo(brand!.id, `${key}_4x5.mp4`, "4:5")], angle: "steps", hook: key, format: "ugc" });
    }
    const { launchId, plan } = await newLaunch({ ...draft(), creatives: { groups: fresh } });
    let result: Awaited<ReturnType<typeof runLaunch>> | undefined;
    let steps = 0;
    // A deadline already passed: each step does one unit of work and hands over.
    do {
      result = await runLaunch(db, storageFromEnv(), launchId, { ...fast, deadline: Date.now() });
      steps++;
    } while (result.status === "running" && steps < 200);
    expect(result.status).toBe("done");
    expect(steps).toBeGreaterThan(3);
    expect(objects("adset").length - before.adsets).toBe(plan.adsets.length);
    expect(objects("ad").length - before.ads).toBe(plan.totals.ads);
  }, 60_000);

  it("lets only one step hold a launch at a time", async () => {
    const { launchId } = await newLaunch({ ...draft(), creatives: { groups: groups.slice(0, 1) } });
    expect(await acquireLaunchLease(db, launchId, 60)).toBe(true);
    expect(await acquireLaunchLease(db, launchId, 60)).toBe(false);
    await releaseLaunchLease(db, launchId);
    expect(await acquireLaunchLease(db, launchId, 60)).toBe(true);
    await releaseLaunchLease(db, launchId);
  });

  it("publishes an Ads Manager-style editor campaign with each object's own settings", async () => {
    const { editorToPlan, newEditorDoc, newAd } = await import("@fahd/shared/editor");
    const d = { brand: "Lumen", market: "US", date: "2026-11-01", pageId: "300000000000001", instagramUserId: null, pixelId: "500000000000001", event: "PURCHASE", link: "https://lumen.example/us", cta: "SHOP_NOW", urlTags: "utm_source=fb", features: {} };
    const doc = newEditorDoc(d);
    doc.campaign = { ...doc.campaign, name: "Editor campaign", campaignBudget: false, bidStrategy: "COST_CAP" };
    const set = doc.adsets[0]!;
    Object.assign(set, { name: "Editor set", budgetType: "lifetime", budget: 90000, endTime: "2026-12-01T00:00:00Z", bidAmount: 2500, ageMin: 30, ageMax: 55, gender: "female", placements: ["instagram_reels", "instagram_stories", "facebook_feed"], attribution: "7d_click" });
    set.ads[0] = { ...set.ads[0]!, name: "Editor ad", creativeIds: groups[0]!.creativeIds, primaryTexts: ["Hi"], displayLink: "lumen.example" };
    set.ads.push({ ...newAd(d, 2), name: "Editor ad 2", creativeIds: groups[1]!.creativeIds, primaryTexts: ["Two"] });
    const plan = editorToPlan(doc, ctxCreatives);
    const [launch] = await db.insert(launches).values({ name: "editor", presetId, createdBy: ownerId, mode: "new_campaign", structure: { ...EMPTY_DRAFT, editor: doc }, status: "queued" }).returning();
    await createLaunchItems(db, launch!.id, plan);
    const result = await runLaunch(db, storageFromEnv(), launch!.id, fast);
    expect(result.status).toBe("done");
    const campaign = objects("campaign").find((o) => o.name === "Editor campaign")!;
    expect(campaign.daily_budget).toBeUndefined();
    const adset = objects("adset").find((o) => o.name === "Editor set")!;
    expect(adset).toMatchObject({ lifetime_budget: 90000, bid_amount: 2500, bid_strategy: "COST_CAP", end_time: "2026-12-01T00:00:00Z", attribution_spec: [{ event_type: "CLICK_THROUGH", window_days: 7 }] });
    expect(adset.targeting).toMatchObject({ age_min: 30, age_max: 55, genders: [2], publisher_platforms: ["instagram", "facebook"], instagram_positions: ["reels", "story"], facebook_positions: ["feed"], targeting_automation: { advantage_audience: 0 } });
    expect(objects("ad").filter((o) => o.name === "Editor ad" || o.name === "Editor ad 2").every((o) => o.status === "PAUSED")).toBe(true);
    const creative = objects("adcreative").find((o) => o.name === "Editor ad")!;
    expect(JSON.stringify(creative.asset_feed_spec)).toContain("lumen.example");
  });

  it("adds editor ad sets to an existing campaign, using its budget mode", async () => {
    const { editorToPlan, newEditorDoc } = await import("@fahd/shared/editor");
    const d = { brand: "Lumen", market: "US", date: "2026-11-02", pageId: "300000000000001", instagramUserId: null, pixelId: "500000000000001", event: "PURCHASE", link: "https://lumen.example/us", cta: "SHOP_NOW", urlTags: "utm_source=fb", features: {} };
    const live = objects("campaign").find((o) => o.name === "Lumen_US_Prospecting")!;
    const existing = { id: "mirror-id", metaId: live.id, name: String(live.name) };
    const campaignsBefore = objects("campaign").length;
    const doc = newEditorDoc(d);
    doc.campaign = { ...doc.campaign, existing: { id: existing.id, metaId: existing.metaId, name: existing.name, campaignBudget: true, bidStrategy: "LOWEST_COST_WITHOUT_CAP" } };
    const set = doc.adsets[0]!;
    Object.assign(set, { name: "Added set", budget: 4000 });
    set.ads[0] = { ...set.ads[0]!, name: "Added ad", creativeIds: groups[0]!.creativeIds, primaryTexts: ["Hi"] };
    const plan = editorToPlan(doc, ctxCreatives);
    const [launch] = await db.insert(launches).values({ name: "into existing", presetId, createdBy: ownerId, mode: "new_campaign", structure: { ...EMPTY_DRAFT, editor: doc }, status: "queued" }).returning();
    await createLaunchItems(db, launch!.id, plan);
    expect((await runLaunch(db, storageFromEnv(), launch!.id, fast)).status).toBe("done");
    expect(objects("campaign").length).toBe(campaignsBefore);
    const adset = objects("adset").find((o) => o.name === "Added set")!;
    // The campaign has an Advantage+ campaign budget, so the ad set gets none of its own.
    expect(adset).toMatchObject({ campaign_id: existing.metaId, status: "PAUSED" });
    expect(adset.daily_budget).toBeUndefined();
  });

  it("creates a Flexible ad: one ad whose images and videos Meta mixes, everything opted out", async () => {
    const { editorToPlan, newEditorDoc } = await import("@fahd/shared/editor");
    const d = { brand: "Lumen", market: "US", date: "2026-11-03", pageId: "300000000000001", instagramUserId: null, pixelId: "500000000000001", event: "PURCHASE", link: "https://lumen.example/us", cta: "SHOP_NOW", urlTags: "utm_source=fb", features: {} };
    const [brand] = await db.select().from(brands).where(eq(brands.name, "Lumen"));
    const images = [await addImage(brand!.id, "flex1_4x5.jpg", "4:5"), await addImage(brand!.id, "flex2_4x5.jpg", "4:5")];
    const doc = newEditorDoc(d);
    doc.campaign = { ...doc.campaign, name: "Flexible campaign", budget: 5000 };
    const set = doc.adsets[0]!;
    set.ads[0] = { ...set.ads[0]!, name: "Flexible ad", flexible: true, creativeIds: [...images, groups[2]!.creativeIds[0]!], primaryTexts: ["One", "Two"], headlines: ["Head"] };
    const [launch] = await db.insert(launches).values({ name: "flexible", presetId, createdBy: ownerId, mode: "new_campaign", structure: { ...EMPTY_DRAFT, editor: doc }, status: "queued" }).returning();
    await createLaunchItems(db, launch!.id, editorToPlan(doc, ctxCreatives));
    expect((await runLaunch(db, storageFromEnv(), launch!.id, fast)).status).toBe("done");
    const ads = objects("ad").filter((o) => o.name === "Flexible ad");
    expect(ads).toHaveLength(1);
    expect(ads[0]!.status).toBe("PAUSED");
    const group = (ads[0]!.creative_asset_groups_spec as { groups: { images: unknown[]; videos: unknown[]; texts: { text_type: string }[]; call_to_action: unknown }[] }).groups[0]!;
    expect(group.images).toHaveLength(2);
    expect(group.videos).toHaveLength(1);
    expect(group.texts.map((t) => t.text_type)).toEqual(["primary_text", "primary_text", "headline"]);
    expect(group.call_to_action).toEqual({ type: "SHOP_NOW", value: { link: "https://lumen.example/us" } });
    // The ad's creative is the standard single format, made from the first file.
    const creative = objects("adcreative").find((o) => o.id === (ads[0]!.creative as { id: string }).id)!;
    expect(creative.asset_feed_spec).toBeUndefined();
    expect(creative.object_story_spec).toBeDefined();
    expect(creative.contextual_multi_ads).toEqual({ enroll_status: "OPT_OUT" });
    const features = (creative.degrees_of_freedom_spec as { creative_features_spec: Record<string, { enroll_status: string }> }).creative_features_spec;
    expect(features.site_extensions).toEqual({ enroll_status: "OPT_OUT" });
    expect(Object.values(features).every((f) => f.enroll_status === "OPT_OUT")).toBe(true);
  });

  it("explains a Flexible ad's text over Meta's 10,000 characters in the launch log", async () => {
    const { editorToPlan, newEditorDoc } = await import("@fahd/shared/editor");
    const d = { brand: "Lumen", market: "US", date: "2026-11-04", pageId: "300000000000001", instagramUserId: null, pixelId: "500000000000001", event: "PURCHASE", link: "https://lumen.example/us", cta: "SHOP_NOW", urlTags: "utm_source=fb", features: {} };
    const [brand] = await db.select().from(brands).where(eq(brands.name, "Lumen"));
    const images = [await addImage(brand!.id, "long1_4x5.jpg", "4:5"), await addImage(brand!.id, "long2_4x5.jpg", "4:5")];
    const doc = newEditorDoc(d);
    doc.campaign = { ...doc.campaign, name: "Long text campaign", budget: 5000 };
    // Past the editor's check (it refuses this before publishing): the runner must still explain Meta's answer.
    doc.adsets[0]!.ads[0] = { ...doc.adsets[0]!.ads[0]!, name: "Long text ad", flexible: true, creativeIds: images, primaryTexts: ["z".repeat(10_500)] };
    const [launch] = await db.insert(launches).values({ name: "long text", presetId, createdBy: ownerId, mode: "new_campaign", structure: { ...EMPTY_DRAFT, editor: doc }, status: "queued" }).returning();
    await createLaunchItems(db, launch!.id, editorToPlan(doc, ctxCreatives));
    await runLaunch(db, storageFromEnv(), launch!.id, fast);
    const [ad] = await db.select().from(launchItems).where(and(eq(launchItems.launchId, launch!.id), eq(launchItems.level, "ad")));
    expect(ad!.status).toBe("failed");
    const [title, detail, fix] = ad!.errorMessage!.split("\n");
    expect(title).toBe("Text too long for a Flexible ad");
    expect(detail).toBe("This field must be at most 10,000 characters long. (Meta field: primary_text)");
    expect(fix).toMatch(/Single ads take the full text/);
    // The ad's own creative took the long text: only the Flexible options are capped.
    expect(objects("adcreative").some((o) => o.name === "Long text ad")).toBe(true);
  });

  it("adds an ad from an existing post to a live ad set, creating nothing else", async () => {
    const { editorToPlan, newEditorDoc } = await import("@fahd/shared/editor");
    const d = { brand: "Lumen", market: "US", date: "2026-11-02", pageId: "300000000000001", instagramUserId: null, pixelId: "500000000000001", event: "PURCHASE", link: "https://lumen.example/us", cta: "SHOP_NOW", urlTags: "utm_source=fb", features: {} };
    const campaign = objects("campaign").find((o) => o.name === "Lumen_US_Prospecting")!;
    const liveSet = objects("adset").find((o) => o.campaign_id === campaign.id)!;
    const counts = { campaign: objects("campaign").length, adset: objects("adset").length };
    const doc = newEditorDoc(d);
    doc.campaign = { ...doc.campaign, existing: { id: "c-mirror", metaId: campaign.id, name: String(campaign.name), campaignBudget: true, bidStrategy: "LOWEST_COST_WITHOUT_CAP" } };
    const set = doc.adsets[0]!;
    set.existing = { id: "s-mirror", metaId: liveSet.id, name: String(liveSet.name) };
    set.ads[0] = { ...set.ads[0]!, name: "Winning post", setup: "existing_post", postId: "https://www.facebook.com/300000000000001/posts/987654321098765/" };
    const [launch] = await db.insert(launches).values({ name: "post into ad set", presetId, createdBy: ownerId, mode: "new_campaign", structure: { ...EMPTY_DRAFT, editor: doc }, status: "queued" }).returning();
    await createLaunchItems(db, launch!.id, editorToPlan(doc, ctxCreatives));
    expect((await runLaunch(db, storageFromEnv(), launch!.id, fast)).status).toBe("done");
    expect({ campaign: objects("campaign").length, adset: objects("adset").length }).toEqual(counts);
    const ad = objects("ad").find((o) => o.name === "Winning post")!;
    expect(ad).toMatchObject({ adset_id: liveSet.id, status: "PAUSED" });
    const creative = objects("adcreative").find((o) => o.id === (ad.creative as { id: string }).id)!;
    expect(creative).toMatchObject({ object_story_id: "300000000000001_987654321098765", url_tags: "utm_source=fb" });
    expect(creative.object_story_spec).toBeUndefined();
  });
});
