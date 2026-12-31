"use server";

import { checkSpend, createLaunchItems } from "@fahd/core";
import { adAccounts, brands, creatives, launches, metaAdsets, metaCampaigns, presets } from "@fahd/db/schema";
import { editorHasErrors, editorToPlan, newEditorDoc, validateEditor, type EditorDoc } from "@fahd/shared/editor";
import { EMPTY_DRAFT } from "@fahd/shared/launch-plan";
import { and, eq, inArray } from "drizzle-orm";
import { redirect } from "next/navigation";
import { z } from "zod";
import { type ActionResult, UserError, runAction } from "@/lib/server/action-result";
import { requireRole } from "@/lib/server/auth";
import { asUser, getDb } from "@/lib/server/db";
import { editorDefaults, isEditorLaunch } from "@/lib/server/editor";
import { GuardrailError, assertNotKilled } from "@/lib/server/guard";
import { kickLaunch } from "@/lib/server/launch-runner";
import { getQueues } from "@/lib/server/queue";

const EDITORS = ["owner", "admin", "buyer"] as const;

/** "Create" → a new Ads Manager-style draft from a preset, opened in the editor. */
export async function createCampaignDraft(presetId: string) {
  const session = await requireRole(...EDITORS);
  const id = z.uuid().parse(presetId);
  const draftId = await asUser(session.userId, async (tx) => {
    const base = await editorDefaults(tx, id);
    if (!base) throw new UserError("Preset not found", "Pick another preset.");
    const doc = newEditorDoc(base.defaults);
    const [row] = await tx
      .insert(launches)
      .values({ name: doc.campaign.name, presetId: id, createdBy: session.userId, mode: "new_campaign", structure: { ...EMPTY_DRAFT, editor: doc }, status: "draft" })
      .returning({ id: launches.id });
    return row!.id;
  });
  redirect(`/create/${draftId}`);
}

type PresetChoice = { presets: { id: string; label: string }[] };

/**
 * Ads table → "Create ad set" on a campaign: an editor draft with that campaign chosen.
 * Needs a preset for the campaign's ad account; with several, returns them to pick from.
 */
export async function createAdsetDraft(campaignId: string, presetId?: string): Promise<ActionResult<PresetChoice>> {
  return draftInside({ campaignId: z.uuid().parse(campaignId) }, presetId);
}

/** Ads table → "Create ad" on an ad set: new ads (a new creative or an existing post) inside it. */
export async function createAdDraft(adsetId: string, presetId?: string): Promise<ActionResult<PresetChoice>> {
  return draftInside({ adsetId: z.uuid().parse(adsetId) }, presetId);
}

/** The draft's name in Drafts and the Launch log. */
function draftName(doc: EditorDoc) {
  if (doc.campaign.existing && doc.adsets.length > 0 && doc.adsets.every((s) => s.existing)) return `${doc.adsets[0]!.existing!.name} · new ads`;
  if (doc.campaign.existing) return `${doc.campaign.existing.name} · new ad sets`;
  return doc.campaign.name.trim();
}

async function draftInside(target: { campaignId: string } | { adsetId: string }, presetId?: string): Promise<ActionResult<PresetChoice>> {
  const session = await requireRole(...EDITORS);
  const pid = presetId ? z.uuid().parse(presetId) : undefined;
  const result = await asUser(session.userId, async (tx) => {
    const [s] = "adsetId" in target ? await tx.select().from(metaAdsets).where(eq(metaAdsets.id, target.adsetId)) : [];
    const campaignId = "adsetId" in target ? s?.campaignId : target.campaignId;
    if ("adsetId" in target && (!s || s.status === "DELETED" || s.status === "ARCHIVED")) return { error: "Ad set not found" as const };
    const [c] = campaignId ? await tx.select().from(metaCampaigns).where(eq(metaCampaigns.id, campaignId)) : [];
    if (!c) return { error: "Campaign not found" as const };
    const options = await tx
      .select({ id: presets.id, market: presets.market, language: presets.language, brand: brands.name })
      .from(presets)
      .innerJoin(brands, eq(brands.id, presets.brandId))
      .where(eq(presets.adAccountId, c.adAccountId));
    const chosen = pid ? options.find((p) => p.id === pid) : options.length === 1 ? options[0] : undefined;
    if (!chosen) return { presets: options.map((p) => ({ id: p.id, label: `${p.brand} · ${p.market} · ${p.language}` })) };
    const base = await editorDefaults(tx, chosen.id);
    if (!base) return { error: "Preset not found" as const };
    const doc = newEditorDoc(base.defaults);
    const existing = base.account.campaigns.find((x) => x.id === c.id);
    if (!existing) return { error: "Campaign not available" as const };
    doc.campaign = { ...doc.campaign, existing };
    if (s) doc.adsets = [{ ...doc.adsets[0]!, name: s.name, existing: { id: s.id, metaId: s.metaId, name: s.name } }];
    const [row] = await tx
      .insert(launches)
      .values({ name: draftName(doc).slice(0, 120), presetId: chosen.id, createdBy: session.userId, mode: "new_campaign", structure: { ...EMPTY_DRAFT, editor: doc }, status: "draft" })
      .returning({ id: launches.id });
    return { draftId: row!.id };
  });
  if ("draftId" in result) redirect(`/create/${result.draftId}`);
  if ("error" in result) return { ok: false, error: { title: result.error!, detail: "Refresh the table and try again." } };
  if (result.presets.length === 0)
    return { ok: false, error: { title: "No preset for this ad account", detail: "A preset holds the Page, pixel and link new ads use.", fix: "Create one in Presets for this ad account, then try again." } };
  return { ok: true, data: { presets: result.presets } };
}

// Loose on purpose: the editor's own checks run before publishing.
const docSchema = z.object({ campaign: z.object({ name: z.string().max(400) }).passthrough(), adsets: z.array(z.object({ key: z.string(), ads: z.array(z.object({ key: z.string() }).passthrough()).max(50) }).passthrough()).max(100) }).passthrough();

/** Autosave of the whole tree while it's a draft. */
export async function saveEditor(id: string, doc: EditorDoc): Promise<ActionResult> {
  return runAction(async () => {
    const session = await requireRole(...EDITORS);
    const launchId = z.uuid().parse(id);
    docSchema.parse(doc);
    const updated = await asUser(session.userId, (tx) =>
      tx
        .update(launches)
        .set({ name: draftName(doc).slice(0, 120) || "Untitled campaign", structure: { ...EMPTY_DRAFT, editor: doc } })
        .where(and(eq(launches.id, launchId), eq(launches.status, "draft")))
        .returning({ id: launches.id }),
    );
    if (!updated.length) return { ok: false, error: { title: "Not saved", detail: "This campaign was already published, or you can't edit it." } };
    return { ok: true };
  });
}

/** Publish: checks again on the server, writes the tree, creates everything paused and opens the log. */
export async function publishEditor(id: string): Promise<ActionResult> {
  const result = await runAction(async () => {
    const session = await requireRole(...EDITORS);
    const launchId = z.uuid().parse(id);
    await assertNotKilled();
    const account = await asUser(session.userId, async (tx) => {
      const [launch] = await tx.select().from(launches).where(eq(launches.id, launchId));
      if (!launch || launch.status !== "draft" || !isEditorLaunch(launch.structure)) throw new UserError("Already published", "Open it from the Launch log.");
      let doc = launch.structure.editor;
      // An existing campaign must still run in this preset's ad account; its settings are read fresh.
      if (doc.campaign.existing) {
        const [live] = await tx
          .select({ id: metaCampaigns.id, metaId: metaCampaigns.metaId, name: metaCampaigns.name, daily: metaCampaigns.dailyBudget, lifetime: metaCampaigns.lifetimeBudget, bid: metaCampaigns.bidStrategy, status: metaCampaigns.status, adAccountId: metaCampaigns.adAccountId, objective: metaCampaigns.objective })
          .from(metaCampaigns)
          .where(eq(metaCampaigns.id, doc.campaign.existing.id));
        const [p] = await tx.select({ adAccountId: presets.adAccountId }).from(presets).where(eq(presets.id, launch.presetId));
        if (!live || live.status === "DELETED" || live.status === "ARCHIVED" || live.adAccountId !== p?.adAccountId)
          throw new UserError("That campaign isn't available", "It was deleted, archived, or belongs to another ad account.", "Pick another campaign on the campaign level, or choose New campaign.");
        // Meta takes Flexible ads only in Sales (and App promotion) campaigns.
        const flexible = doc.adsets.some((s) => s.ads.some((a) => a.flexible && a.setup !== "existing_post"));
        if (flexible && live.objective && live.objective !== "OUTCOME_SALES" && live.objective !== "OUTCOME_APP_PROMOTION")
          throw new UserError("Flexible ads need a Sales campaign", `${live.name} uses another objective, and Meta refuses the Flexible format there.`, "Turn off Flexible on those ads, or create them in a new campaign.");
        const bid = ["COST_CAP", "LOWEST_COST_WITH_BID_CAP", "LOWEST_COST_WITH_MIN_ROAS"].includes(live.bid ?? "") ? live.bid : "LOWEST_COST_WITHOUT_CAP";
        doc = { ...doc, campaign: { ...doc.campaign, existing: { id: live.id, metaId: live.metaId, name: live.name, campaignBudget: live.daily !== null || live.lifetime !== null, bidStrategy: bid as NonNullable<typeof doc.campaign.existing>["bidStrategy"] } } };
      }
      // Existing ad sets must still run inside that campaign; their names and IDs are read fresh.
      const setIds = doc.adsets.flatMap((s) => (s.existing ? [s.existing.id] : []));
      if (setIds.length) {
        const live = await tx
          .select({ id: metaAdsets.id, metaId: metaAdsets.metaId, name: metaAdsets.name, status: metaAdsets.status, campaignId: metaAdsets.campaignId })
          .from(metaAdsets)
          .where(inArray(metaAdsets.id, setIds));
        const byId = new Map(live.map((s) => [s.id, s]));
        doc = {
          ...doc,
          adsets: doc.adsets.map((s) => {
            if (!s.existing) return s;
            const l = byId.get(s.existing.id);
            if (!l || l.status === "DELETED" || l.status === "ARCHIVED" || l.campaignId !== doc.campaign.existing?.id)
              throw new UserError(`${s.existing.name} isn't available`, "The ad set was deleted, archived, or isn't in this campaign.", "Remove it from the left panel, or start again from the Ads table.");
            return { ...s, existing: { id: l.id, metaId: l.metaId, name: l.name } };
          }),
        };
      }
      const [preset] = await tx
        .select({ adAccountId: presets.adAccountId, launchEnabled: adAccounts.launchEnabled, accountName: adAccounts.name })
        .from(presets)
        .innerJoin(adAccounts, eq(adAccounts.id, presets.adAccountId))
        .where(eq(presets.id, launch.presetId));
      if (!preset) throw new Error("Preset not found");
      if (!preset.launchEnabled) throw new UserError("Launches are off for this ad account", `${preset.accountName} doesn't accept launches yet.`, "Turn on Launches in Settings → Ad accounts.");
      const ids = [...new Set(doc.adsets.flatMap((s) => s.ads.flatMap((a) => a.creativeIds)))];
      const files = ids.length ? await tx.select({ id: creatives.id, ratio: creatives.ratio, kind: creatives.kind }).from(creatives).where(inArray(creatives.id, ids)) : [];
      const fileMap = Object.fromEntries(files.map((f) => [f.id, { ratio: f.ratio, kind: f.kind }]));
      const issues = validateEditor(doc, fileMap);
      if (editorHasErrors(issues)) throw new UserError("Fix the highlighted fields first", `${issues.filter((i) => i.level === "error").length} things need attention.`, "Items with a red dot in the left panel show what's missing.");
      const plan = editorToPlan(doc, fileMap);
      // Nothing spends yet (everything is paused), so only the account maximum is checked here.
      const decision = await checkSpend(getDb(), { adAccountId: preset.adAccountId, role: session.role, increase: 0 });
      if (decision.decision === "block") throw new GuardrailError(decision);
      await createLaunchItems(tx, launchId, plan);
      await tx.update(launches).set({ status: "queued" }).where(eq(launches.id, launchId));
      return preset.adAccountId;
    });
    const queues = getQueues();
    if (queues) await queues.add({ kind: "launch", adAccountId: account, launchId }, launchId);
    else await kickLaunch(launchId);
    return { ok: true };
  });
  if (result.ok) redirect(`/launches/${id}`);
  return result;
}
