import { metaAds } from "@fahd/db/schema";
import { MetaApiError, previewFrame } from "@fahd/meta";
import { AD_PREVIEW_FORMATS, type AdPreviewFormat } from "@fahd/shared/meta-options";
import { eq } from "drizzle-orm";
import { loadCreative, type Creative } from "./ad-copy";
import { clientForAdAccount } from "./meta-client";
import type { AnyDb } from "./types";

/**
 * What Ads Manager's ad preview plays: every video (and image) of a live ad. `source` is
 * Meta's signed CDN link to the file (no token in it); it's null when Meta won't share
 * the file (a Page's own video behind an existing post), so the poster is shown instead.
 */
export type AdMediaItem =
  | { kind: "video"; id: string; source: string | null; poster: string | null; seconds: number | null }
  | { kind: "image"; url: string };
export type AdMedia = { items: AdMediaItem[]; post: boolean };

type Group = { videos?: { video_id?: string }[]; images?: { hash?: string; url?: string }[] };
type FeedMedia = { videos?: { video_id?: string; thumbnail_url?: string }[]; images?: { hash?: string; url?: string }[] };
type Video = { id: string; source?: string; picture?: string; length?: number };

/** Images and videos of the creative, in the order the ad shows them, each once. */
export function creativeMedia(c: Creative, groups: Group[] = []) {
  const videos: { id: string; poster: string | null }[] = [];
  const images: { hash?: string; url?: string }[] = [];
  const addVideo = (id: string | undefined, poster?: string | null) => {
    if (id && !videos.some((v) => v.id === id)) videos.push({ id, poster: poster ?? null });
  };
  const addImage = (img: { hash?: string; url?: string } | undefined) => {
    if (img && (img.hash || img.url) && !images.some((i) => (img.hash && i.hash === img.hash) || (img.url && i.url === img.url))) images.push(img);
  };
  const video = c.object_story_spec?.video_data as { video_id?: string; image_url?: string } | undefined;
  addVideo(video?.video_id, video?.image_url ?? c.thumbnail_url);
  const feed = c.asset_feed_spec as FeedMedia | undefined;
  for (const v of feed?.videos ?? []) addVideo(v.video_id, v.thumbnail_url);
  // A Flexible ad's options live on the ad (creative_asset_groups_spec), not on its creative.
  for (const g of groups) {
    for (const v of g.videos ?? []) addVideo(v.video_id);
    for (const i of g.images ?? []) addImage(i);
  }
  addVideo(c.video_id, c.thumbnail_url);
  const link = c.object_story_spec?.link_data as { picture?: string; image_hash?: string } | undefined;
  if (!videos.length) addImage(link?.picture ? { url: link.picture } : link?.image_hash ? { hash: link.image_hash } : undefined);
  for (const i of feed?.images ?? []) addImage(i);
  if (!videos.length && !images.length && (c.image_url || c.thumbnail_url)) addImage({ url: c.image_url ?? c.thumbnail_url });
  return { videos, images };
}

/** Reads the live ad's media from Meta for the preview panel (reads only, nothing is changed). */
export async function loadAdMedia(db: AnyDb, adId: string): Promise<AdMedia> {
  const [{ client, metaAccountId, creative }, groups] = await Promise.all([
    loadCreative(db, adId, { fields: "video_id,image_url,thumbnail_url", thumbnail_width: 720, thumbnail_height: 720 }),
    flexibleGroups(db, adId),
  ]);
  const { videos, images } = creativeMedia(creative, groups);
  const opts = { accountId: metaAccountId, interactive: true };

  const found = await Promise.all(
    videos.slice(0, 10).map((v) =>
      client.get<Video>(v.id, { fields: "source,picture,length" }, opts).catch((e: unknown) => {
        if (e instanceof MetaApiError && (e.kind === "auth" || e.kind === "rate_limit")) throw e;
        return { id: v.id } as Video;
      }),
    ),
  );
  // Images known only by hash: one lookup for all of them.
  const hashes = images.filter((i) => !i.url && i.hash).map((i) => i.hash!);
  const urls = new Map<string, string>();
  if (hashes.length) {
    const res = await client
      .get<{ data: { hash: string; url?: string; permalink_url?: string }[] }>(`${metaAccountId}/adimages`, { hashes: JSON.stringify(hashes), fields: "hash,url,permalink_url" }, opts)
      .catch(() => ({ data: [] }));
    for (const img of res.data) if (img.url ?? img.permalink_url) urls.set(img.hash, (img.url ?? img.permalink_url)!);
  }

  const items: AdMediaItem[] = [
    ...videos.slice(0, 10).map((v, i): AdMediaItem => {
      const live = found[i]!;
      return { kind: "video", id: v.id, source: live.source ?? null, poster: live.picture ?? v.poster ?? creative.thumbnail_url ?? null, seconds: typeof live.length === "number" ? live.length : null };
    }),
    ...images.flatMap((i): AdMediaItem[] => {
      const url = i.url ?? (i.hash ? urls.get(i.hash) : undefined);
      return url ? [{ kind: "image", url }] : [];
    }),
  ];
  if (!items.length && creative.thumbnail_url) items.push({ kind: "image", url: creative.thumbnail_url });
  return { items, post: Boolean(creative.object_story_id) };
}

/** A Flexible ad's asset groups. Other ads have none, and a refusal just means none. */
async function flexibleGroups(db: AnyDb, adId: string): Promise<Group[]> {
  const [ad] = await db.select({ metaId: metaAds.metaId, adAccountId: metaAds.adAccountId }).from(metaAds).where(eq(metaAds.id, adId));
  if (!ad) return [];
  const { client, metaAccountId } = await clientForAdAccount(db, ad.adAccountId);
  const res = await client
    .get<{ creative_asset_groups_spec?: { groups?: Group[] } }>(ad.metaId, { fields: "creative_asset_groups_spec" }, { accountId: metaAccountId, interactive: true })
    .catch(() => ({}) as { creative_asset_groups_spec?: { groups?: Group[] } });
  return res.creative_asset_groups_spec?.groups ?? [];
}

/** Ads Manager's placement preview of the live ad, rendered by Meta (an iframe on facebook.com). */
export async function loadAdPreview(db: AnyDb, adId: string, format: AdPreviewFormat) {
  if (!AD_PREVIEW_FORMATS.some((f) => f.key === format)) throw new MetaApiError({ kind: "guard", message: "Unknown placement" });
  const [ad] = await db.select({ metaId: metaAds.metaId, adAccountId: metaAds.adAccountId }).from(metaAds).where(eq(metaAds.id, adId));
  if (!ad) throw new Error("ad not found");
  const { client, metaAccountId } = await clientForAdAccount(db, ad.adAccountId);
  const res = await client.get<{ data: { body: string }[] }>(`${ad.metaId}/previews`, { ad_format: format }, { accountId: metaAccountId, interactive: true });
  const frame = res.data[0] ? previewFrame(res.data[0].body) : null;
  if (!frame) throw new MetaApiError({ kind: "guard", message: "Meta has no preview of this ad for that placement" });
  return frame;
}
