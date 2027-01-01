import { createHash } from "node:crypto";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { SAMPLE_MP4 } from "./sample-video";

/**
 * A stateful stand-in for the Graph API, for local development and end-to-end
 * tests (META_GRAPH_HOST=http://localhost:4010). It answers the calls the app
 * makes, in Meta's response format, and never talks to Meta.
 *
 * Any Bearer token starting with "EAAFAKE" is valid. Control endpoints:
 *   POST /__fake/fail   {"match": "regex on METHOD path", "status": 400, "error": {...}, "times": 1}
 *   POST /__fake/reset  restore the initial state
 *   POST /__fake/refuse-feature  {"key": "music"}  refuse that Advantage+ creative feature key, like Meta
 *   POST /__fake/refuse-image-asset-feed  {"at": "creative" | "ad" | null}  "The link field is required" for image asset feeds
 *   POST /__fake/app-mode  {"mode": "development"}  creatives made now can't become ads (Meta subcode 1885183)
 *   GET  /__fake/state  everything the fake holds
 *   GET  /__fake/video/<id>.mp4  the file behind every video's `source` (a short test pattern)
 *   GET  /__fake/preview?ad=<id>&format=<ad_format>  the page behind a preview iframe
 */

type Obj = Record<string, unknown> & { id: string; type: string; account_id?: string };
type Failure = { match: RegExp; status: number; error: Record<string, unknown>; times: number };

export const FAKE_BUSINESS_ID = "100000000000001";
export const FAKE_TOKEN_PREFIX = "EAAFAKE";
/** Meta hands out video upload chunks; the fake uses 50 MB. */
const CHUNK = 50 * 1024 * 1024;

const ACCOUNTS = [
  { id: "act_200000000000001", name: "Lumen US", currency: "USD", timezone_name: "America/New_York" },
  { id: "act_200000000000002", name: "Lumen UK", currency: "GBP", timezone_name: "Europe/London" },
  { id: "act_200000000000003", name: "Arbor FR", currency: "EUR", timezone_name: "Europe/Paris" },
];

function initialState() {
  const objects = new Map<string, Obj>();
  let seq = 0;
  let videoSeq = 0;
  const id = () => `23${String(++seq).padStart(14, "0")}`;
  const add = (o: Omit<Obj, "id"> & { id?: string }) => {
    const obj = { ...o, id: o.id ?? id() } as Obj;
    objects.set(obj.id, obj);
    return obj;
  };

  ACCOUNTS.forEach((a, ai) => {
    add({ ...a, type: "adaccount", account_status: 1, amount_spent: String(1_000_000 * (ai + 1)) });
    add({ id: `30000000000000${ai + 1}`, type: "page", name: `${a.name.split(" ")[0]} page`, business: FAKE_BUSINESS_ID });
    add({ id: `40000000000000${ai + 1}`, type: "instagram", username: `${a.name.toLowerCase().replace(" ", "_")}`, account_id: a.id });
    add({ id: `50000000000000${ai + 1}`, type: "pixel", name: `${a.name} pixel`, account_id: a.id });
    for (let c = 0; c < 2; c++) {
      const campaign = add({
        type: "campaign",
        account_id: a.id,
        name: `${a.name.replace(" ", "_")}_${c === 0 ? "Prospecting" : "Scaling"}`,
        status: "ACTIVE",
        effective_status: "ACTIVE",
        objective: "OUTCOME_SALES",
        bid_strategy: "LOWEST_COST_WITHOUT_CAP",
        daily_budget: c === 0 ? "15000" : "40000",
      });
      for (let s = 0; s < 2; s++) {
        const paused = c === 1 && s === 1;
        const adset = add({
          type: "adset",
          account_id: a.id,
          campaign_id: campaign.id,
          name: `${a.name.replace(" ", "_")}_${s === 0 ? "glow" : "routine"}_${c * 2 + s + 1}`,
          status: paused ? "PAUSED" : "ACTIVE",
          effective_status: paused ? "PAUSED" : "ACTIVE",
          optimization_goal: "OFFSITE_CONVERSIONS",
          billing_event: "IMPRESSIONS",
          targeting: { geo_locations: { countries: [a.currency === "EUR" ? "FR" : a.currency === "GBP" ? "GB" : "US"] } },
        });
        for (let d = 0; d < 3; d++) {
          const effective = paused ? "ADSET_PAUSED" : ["ACTIVE", "ACTIVE", "IN_PROCESS", "DISAPPROVED", "ACTIVE", "WITH_ISSUES"][(ai + c + s + d) % 6];
          // hook1 is a video ad, hook2 a video ad with two size versions, hook3 an image.
          const page = `30000000000000${ai + 1}`;
          const link = "https://lumen.example";
          // Own id range, so seeded ids (and the insights derived from them) stay as they were.
          const video = (n: string) => add({ id: `24${String(++videoSeq).padStart(14, "0")}`, type: "advideo", account_id: a.id, title: n }).id;
          const media =
            d === 0
              ? { object_story_spec: { page_id: page, video_data: { video_id: video(`hook1 ${a.id}`), image_url: thumb("hook1"), message: "Glow in 7 days.", title: "Lumen serum", call_to_action: { type: "SHOP_NOW", value: { link } } } } }
              : d === 1
                ? {
                    object_story_spec: { page_id: page },
                    asset_feed_spec: { videos: [{ video_id: video(`hook2 9x16 ${a.id}`), thumbnail_url: thumb("hook2 9:16") }, { video_id: video(`hook2 4x5 ${a.id}`), thumbnail_url: thumb("hook2 4:5") }], bodies: [{ text: "Your routine, simpler." }], titles: [{ text: "Lumen serum" }], link_urls: [{ website_url: link }], call_to_action_types: ["SHOP_NOW"], ad_formats: ["SINGLE_VIDEO"] },
                  }
                : {};
          const creative = add({ type: "adcreative", account_id: a.id, name: `hook${d + 1} creative`, thumbnail_url: thumb(`hook${d + 1}`), ...media });
          add({
            type: "ad",
            account_id: a.id,
            campaign_id: campaign.id,
            adset_id: adset.id,
            name: `hook${d + 1}_ugc_${d + 1}`,
            status: "ACTIVE",
            effective_status: effective,
            creative: { id: creative.id, thumbnail_url: creative.thumbnail_url },
          });
        }
      }
    }
  });
  return { objects, seq, failures: [] as Failure[], videoPolls: new Map<string, number>(), refusedFeatures: new Set<string>(), appMode: "live" as "live" | "development", refuseImageAssetFeed: null as null | "creative" | "ad" };
}

function thumb(seed: string) {
  const hue = Number.parseInt(createHash("md5").update(seed).digest("hex").slice(0, 2), 16);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="108" height="192"><rect width="108" height="192" fill="hsl(${hue},45%,62%)"/><text x="54" y="100" font-family="sans-serif" font-size="14" fill="white" text-anchor="middle">${seed}</text></svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

/** Stable pseudo-random number in [0, 1) for a key. */
function unit(key: string) {
  return Number.parseInt(createHash("sha1").update(key).digest("hex").slice(0, 8), 16) / 0xffffffff;
}

function insightRow(ad: Obj, date: string) {
  const r = (k: string, min: number, max: number) => min + unit(`${ad.id}:${date}:${k}`) * (max - min);
  if (ad.effective_status !== "ACTIVE" && ad.effective_status !== "WITH_ISSUES") return null;
  const spend = r("spend", 20, 300);
  const impressions = Math.round((spend / r("cpm", 8, 20)) * 1000);
  const clicks = Math.round(impressions * r("ctr", 0.006, 0.02));
  const purchases = Math.round(clicks * r("cvr", 0.015, 0.045));
  const value = purchases * r("aov", 45, 75);
  const plays = Math.round(impressions * r("hook", 0.22, 0.4));
  const thru = Math.round(impressions * r("hold", 0.07, 0.15));
  return {
    account_id: String(ad.account_id).replace("act_", ""),
    campaign_id: ad.campaign_id,
    adset_id: ad.adset_id,
    ad_id: ad.id,
    date_start: date,
    date_stop: date,
    spend: spend.toFixed(2),
    impressions: String(impressions),
    inline_link_clicks: String(clicks),
    actions: [
      { action_type: "purchase", value: String(purchases) },
      { action_type: "video_view", value: String(plays) },
      { action_type: "add_to_cart", value: String(Math.round(clicks * r("atc", 0.06, 0.12))) },
      { action_type: "initiate_checkout", value: String(Math.round(clicks * r("ic", 0.03, 0.06))) },
    ],
    action_values: [{ action_type: "purchase", value: value.toFixed(2) }],
    video_thruplay_watched_actions: [{ action_type: "video_view", value: String(thru) }],
  };
}

function days(since: string, until: string) {
  const out: string[] = [];
  for (let d = new Date(`${since}T00:00:00Z`); d <= new Date(`${until}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 1)) {
    out.push(d.toISOString().slice(0, 10));
  }
  return out;
}

function graphError(code: number, message: string, extra: Record<string, unknown> = {}) {
  return { error: { message, type: "OAuthException", code, fbtrace_id: "FAKEtrace", ...extra } };
}

export function createFakeGraph() {
  let state = initialState();
  /** This server's own address, for links a browser follows (video files, preview pages). */
  let origin = "http://127.0.0.1";
  const reports = new Map<string, { accountId: string; since: string; until: string }>();

  const nextId = () => `23${String(++state.seq).padStart(14, "0")}`;
  const list = (type: string, accountId?: string) =>
    [...state.objects.values()].filter((o) => o.type === type && (!accountId || o.account_id === accountId));
  const page = (data: unknown[]) => ({ data, paging: { cursors: { before: "MA", after: "MA" } } });

  function handle(method: string, path: string, params: Record<string, string>): [number, unknown] {
    const parts = path.split("/").filter(Boolean);
    const [head, edge] = parts;
    const json = (k: string) => {
      try {
        return JSON.parse(params[k] ?? "null");
      } catch {
        return params[k];
      }
    };

    if (method === "POST" && parts.length === 0 && params.batch) {
      const results: Record<string, string> = {};
      const batch = json("batch") as { method: string; relative_url: string; body?: string; name?: string; omit_response_on_success?: boolean }[];
      // Like Meta: a named request that a later one references gets a null response unless omit_response_on_success is false.
      const referenced = new Set(batch.flatMap((r) => [...`${r.relative_url} ${r.body ?? ""}`.matchAll(/\{result=([^:]+):/g)].map((m) => m[1]!)));
      const out = batch.map((req) => {
        const resolve = (s: string) => s.replace(/\{result=([^:]+):\$\.id\}/g, (_, n: string) => results[n] ?? "");
        const [p, query] = resolve(req.relative_url).split("?");
        const body = Object.fromEntries(new URLSearchParams(resolve(req.body ?? query ?? "")));
        const [code, res] = handle(req.method, p!.replace(/^v\d+\.\d+\//, ""), body);
        if (req.name && code === 200) results[req.name] = (res as { id?: string }).id ?? "";
        if (req.name && code === 200 && referenced.has(req.name) && req.omit_response_on_success !== false) return null;
        return { code, body: JSON.stringify(res) };
      });
      return [200, out];
    }

    if (head === "me" && !edge) return [200, { id: "61550000000001", name: "fahd-ads-launcher" }];
    if (head === "me" && edge === "permissions") {
      return [200, { data: ["ads_management", "ads_read", "business_management", "pages_show_list", "pages_read_engagement", "pages_manage_ads", "pages_manage_metadata", "instagram_basic"].map((permission) => ({ permission, status: "granted" })) }];
    }
    if (head === FAKE_BUSINESS_ID && !edge) return [200, { id: FAKE_BUSINESS_ID, name: "Fahd Holdings (fake)" }];
    if (head === FAKE_BUSINESS_ID && edge === "owned_ad_accounts") return [200, page(list("adaccount").map(strip))];
    if (head === FAKE_BUSINESS_ID && edge === "client_ad_accounts") return [200, page([])];
    if (head === FAKE_BUSINESS_ID && edge === "owned_pages") return [200, page(list("page").map(strip))];
    // A partner business shares one Page with this business (Business Settings → Pages → partner access).
    if (head === FAKE_BUSINESS_ID && edge === "client_pages") return [200, page([{ id: "300000000000091", name: "Partner page" }])];

    if (head?.startsWith("act_")) {
      if (!state.objects.has(head)) return [400, graphError(100, `Unsupported get request. Object with ID '${head}' does not exist`)];
      if (method === "GET" && edge === "instagram_accounts") return [200, page(list("instagram", head).map(strip))];
      // Pages the ad account may promote: the business's own plus one only this account can use.
      if (method === "GET" && edge === "promote_pages")
        return [200, page([...list("page").map((p) => ({ id: p.id, name: p.name })), { id: `30000000000008${head.slice(-1)}`, name: `Creator page ${head.slice(-1)}` }])];
      // Meta's suggested beneficiary/payer names for EU ads (Digital Services Act).
      if (method === "GET" && edge === "dsa_recommendations") return [200, { data: [{ recommendations: [`${String(state.objects.get(head)!.name).split(" ")[0]} Ltd`] }] }];
      if (method === "GET" && edge === "adspixels") return [200, page(list("pixel", head).map(strip))];
      if (method === "GET" && (edge === "campaigns" || edge === "adsets" || edge === "ads")) {
        const filtering = (json("filtering") as { field: string; operator: string; value: string }[] | null) ?? [];
        const byName = filtering.find((f) => f.field === "name" && f.operator === "EQUAL")?.value;
        return [200, page(list(edge.slice(0, -1), head).filter((o) => o.status !== "DELETED" && (!byName || o.name === byName)).map(strip))];
      }
      if (method === "GET" && edge === "insights") {
        const range = json("time_range") as { since: string; until: string } | null;
        const today = new Date().toISOString().slice(0, 10);
        const span = range ?? { since: today, until: today };
        const rows = list("ad", head).flatMap((ad) => days(span.since, span.until).map((d) => insightRow(ad, d)).filter((r) => r !== null));
        // Reach for a whole range at a coarser level: unique people, so less than impressions.
        if (params.level && params.level !== "ad") {
          const level = params.level as "account" | "campaign" | "adset";
          const groups = new Map<string, number>();
          for (const r of rows) {
            const id = level === "account" ? head : String(level === "campaign" ? r.campaign_id : r.adset_id);
            groups.set(id, (groups.get(id) ?? 0) + Number(r.impressions));
          }
          return [200, page([...groups].map(([id, impressions]) => ({ [`${level}_id`]: id.replace("act_", ""), reach: String(Math.round(impressions / 1.6)), date_start: span.since, date_stop: span.until })))];
        }
        return [200, page(rows)];
      }
      if (method === "POST" && edge === "insights") {
        const range = json("time_range") as { since: string; until: string };
        const id = nextId();
        reports.set(id, { accountId: head, ...range });
        return [200, { report_run_id: id }];
      }
      if (method === "POST" && (edge === "campaigns" || edge === "adsets" || edge === "ads")) {
        if (params.status !== "PAUSED") return [400, graphError(100, "Fake Graph only accepts PAUSED creates")];
        if (!params.name) return [400, graphError(100, "Invalid parameter", { error_user_title: "Name missing", error_user_msg: "Give this object a name." })];
        const type = edge.slice(0, -1);
        // Like Meta: an ad set reaching the EU must name its beneficiary and payer.
        const EU = ["AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU", "IE", "IT", "LV", "LT", "LU", "MT", "NL", "PL", "PT", "RO", "SK", "SI", "ES", "SE"];
        const countries = (json("targeting") as { geo_locations?: { countries?: string[] } } | null)?.geo_locations?.countries ?? [];
        if (type === "adset" && countries.some((c) => EU.includes(c)) && (!params.dsa_beneficiary || !params.dsa_payor))
          return [400, graphError(100, "Invalid parameter", { error_subcode: 3858081, error_user_title: "No advertiser indicated", error_user_msg: "Enter the person or organization being promoted by an ad. Find out more at https://www.facebook.com/business/help/605021638170961/" })];
        const obj: Obj = { id: nextId(), type, account_id: head, effective_status: "PAUSED", created_time: new Date().toISOString() };
        // IDs stay strings, as Meta returns them (JSON.parse would turn "1202…" into a number).
        for (const [k, v] of Object.entries(params)) obj[k] = k.endsWith("_id") ? v : (json(k) ?? v);
        if (type === "ad") {
          const creativeId = (obj.creative as { creative_id?: string })?.creative_id;
          const creative = creativeId ? state.objects.get(creativeId) : undefined;
          if (!creative) return [400, graphError(100, "Invalid parameter", { error_user_title: "Creative not found", error_user_msg: "The ad's creative does not exist." })];
          if (state.refuseImageAssetFeed === "ad" && (creative.asset_feed_spec as { images?: unknown[] } | undefined)?.images?.length) return [400, graphError(100, "Invalid parameter", { error_subcode: 1443048, error_user_title: "Required Field Is Missing", error_user_msg: "The link field is required. Please complete the field to continue." })];
          // Meta: a creative made while the app was in Development mode can't run as an ad.
          if (creative.made_in_development)
            return [400, graphError(100, "Invalid parameter", { error_subcode: 1885183, error_user_title: "Ads creative post was created by an app that is in development mode", error_user_msg: "Ads creative post was created by an app that is in development mode. It must be in public to create this ad." })];
          obj.creative = { id: creative.id, thumbnail_url: creative.thumbnail_url };
          const adset = state.objects.get(String(obj.adset_id));
          obj.campaign_id = adset?.campaign_id;
          // Like Meta: Flexible ads (creative_asset_groups_spec) only in Sales or App promotion
          // campaigns; every group needs media, one CTA type and at most 5 texts per type.
          const groups = (obj.creative_asset_groups_spec as { groups?: { images?: unknown[]; videos?: unknown[]; texts?: { text_type: string }[]; call_to_action?: { type?: string } }[] } | undefined)?.groups;
          if (groups) {
            const objective = state.objects.get(String(adset?.campaign_id))?.objective;
            if (objective !== "OUTCOME_SALES" && objective !== "OUTCOME_APP_PROMOTION")
              return [400, graphError(100, "Invalid parameter", { error_subcode: 3858343, error_user_title: "Flexible format isn't available", error_user_msg: "The flexible ad format is only available for campaigns with the sales or app promotion objective." })];
            const counts = (g: (typeof groups)[number], t: string) => (g.texts ?? []).filter((x) => x.text_type === t).length;
            const bad = groups.find((g) => !(g.images?.length || g.videos?.length) || ["primary_text", "headline", "description"].some((t) => counts(g, t) > 5) || !g.call_to_action?.type);
            if (!groups.length || bad) return [400, graphError(100, "Invalid parameter", { error_user_title: "Invalid asset group", error_user_msg: "Each asset group needs at least one image or video, one call to action and at most 5 texts of each type." })];
            // Like Meta: each text in the groups is capped at 10,000 characters (single-format creatives take more).
            const long = groups.flatMap((g) => (g.texts ?? []) as { text?: string; text_type: string }[]).find((t) => (t.text ?? "").length > 10_000);
            if (long) return [400, graphError(100, "Invalid parameter", { error_user_title: "Invalid parameter", error_user_msg: "This field must be at most 10,000 characters long.", error_data: { blame_field_specs: [[long.text_type]] } })];
          }
        }
        state.objects.set(obj.id, obj);
        return [200, { id: obj.id }];
      }
      if (method === "POST" && edge === "adcreatives") {
        const feed = json("asset_feed_spec") as { images?: unknown[] } | null;
        if (state.refuseImageAssetFeed === "creative" && feed?.images?.length) return [400, graphError(100, "Invalid parameter", { error_subcode: 1443048, error_user_title: "Required Field Is Missing", error_user_msg: "The link field is required. Please complete the field to continue." })];
        // Like Meta: a feature key it doesn't know is refused (keys are set with POST /__fake/refuse-feature).
        const features = (json("degrees_of_freedom_spec") as { creative_features_spec?: Record<string, unknown> } | null)?.creative_features_spec ?? {};
        const refused = Object.keys(features).find((k) => state.refusedFeatures.has(k));
        if (refused) return [400, graphError(100, `(#100) Param key '${refused}' in degrees_of_freedom_spec[creative_features_spec] must be one of {IG_VIDEO_NATIVE_SUBTITLE, IMAGE_ANIMATION} - got "${refused}".`)];
        const obj: Obj = { id: nextId(), type: "adcreative", account_id: head, thumbnail_url: thumb(params.name ?? "creative"), made_in_development: state.appMode === "development" };
        for (const [k, v] of Object.entries(params)) obj[k] = json(k) ?? v;
        state.objects.set(obj.id, obj);
        return [200, { id: obj.id }];
      }
      if (method === "GET" && edge === "adimages") {
        const hashes = (json("hashes") as string[] | null) ?? [];
        return [200, page(hashes.map((hash) => ({ hash, url: thumb(hash.slice(0, 8)) })))];
      }
      if (method === "POST" && edge === "adimages") {
        const hash = createHash("md5").update(params.bytes ?? params.filename ?? String(Math.random())).digest("hex");
        const name = params.filename ?? "image";
        return [200, { images: { [name]: { hash, url: thumb(name) } } }];
      }
      if (method === "POST" && edge === "advideos") {
        if (params.upload_phase === "start") {
          const id = nextId();
          state.objects.set(id, { id, type: "advideo", account_id: head, size: Number(params.file_size) });
          return [200, { upload_session_id: `${id}s`, video_id: id, start_offset: "0", end_offset: String(Math.min(Number(params.file_size), CHUNK)) }];
        }
        if (params.upload_phase === "transfer") {
          const video = state.objects.get(params.upload_session_id!.slice(0, -1));
          const size = Number(video?.size ?? 0);
          const next = Number(params.start_offset) + Number(params.chunk_size ?? 0);
          if (video) video.received = next;
          return [200, { start_offset: String(next), end_offset: String(Math.min(next + CHUNK, size)) }];
        }
        if (params.upload_phase === "finish") return [200, { success: true }];
        const id = nextId();
        state.objects.set(id, { id, type: "advideo", account_id: head, file_url: params.file_url });
        return [200, { id }];
      }
    }

    const report = head ? reports.get(head) : undefined;
    if (report && method === "GET" && edge === "insights") {
      return [200, page(list("ad", report.accountId).flatMap((ad) => days(report.since, report.until).map((d) => insightRow(ad, d)).filter(Boolean)))];
    }
    if (report && method === "GET" && !edge) return [200, { id: head, async_status: "Job Completed", async_percent_completion: 100 }];

    const obj = head ? state.objects.get(head) : undefined;
    if (!obj) return [400, graphError(100, `Unsupported request. Object with ID '${head}' does not exist`)];

    if (method === "GET" && obj.type === "advideo" && !edge && /\bsource\b/.test(params.fields ?? "")) {
      return [200, { id: obj.id, source: `${origin}/__fake/video/${obj.id}.mp4?oh=fake`, picture: thumb(String(obj.title ?? obj.id)), length: 2 }];
    }
    if (method === "GET" && obj.type === "advideo" && !edge) {
      const polls = (state.videoPolls.get(obj.id) ?? 0) + 1;
      state.videoPolls.set(obj.id, polls);
      return [200, { id: obj.id, status: { video_status: polls >= 2 ? "ready" : "processing", processing_progress: polls >= 2 ? 100 : 50 } }];
    }
    if (method === "GET" && edge === "thumbnails") {
      return [200, { data: [{ id: `${obj.id}t`, uri: thumb(obj.id), is_preferred: true, width: 1080, height: 1920 }] }];
    }
    if (method === "GET" && edge === "previews") {
      const tall = /STORY|REELS/.test(params.ad_format ?? "");
      const src = `${origin}/__fake/preview?ad=${obj.id}&amp;format=${params.ad_format}`;
      return [200, { data: [{ body: `<iframe src="${src}" width="${tall ? 320 : 500}" height="${tall ? 570 : 640}" scrolling="yes" style="border: none;"></iframe>` }] }];
    }
    if (method === "GET" && (edge === "adsets" || edge === "ads") && (obj.type === "campaign" || obj.type === "adset")) {
      const parentKey = obj.type === "campaign" ? "campaign_id" : "adset_id";
      return [200, page([...state.objects.values()].filter((o) => o.type === edge.slice(0, -1) && o[parentKey] === obj.id && o.status !== "DELETED").map(strip))];
    }
    if (method === "POST" && edge === "copies") {
      if (params.status_option !== "PAUSED") return [400, graphError(100, "Fake Graph only accepts PAUSED copies")];
      const rename = json("rename_options") as { rename_suffix?: string; rename_strategy?: string } | null;
      const suffix = rename?.rename_strategy === "NO_RENAME" ? "" : (rename?.rename_suffix ?? " - Copy");
      const now = new Date().toISOString();
      const clone = (src: Obj, patch: Partial<Obj>, top: boolean): Obj => {
        const c: Obj = { ...src, ...patch, id: nextId(), status: "PAUSED", effective_status: "PAUSED", created_time: now };
        if (top) c.name = `${String(src.name)}${suffix}`;
        state.objects.set(c.id, c);
        return c;
      };
      const deep = params.deep_copy === "true" || (params.deep_copy as unknown) === true;
      // Like Meta: one synchronous copy request may hold fewer than 3 objects in total.
      if (deep) {
        const sets = obj.type === "campaign" ? [...state.objects.values()].filter((o) => o.type === "adset" && o.campaign_id === obj.id && o.status !== "DELETED") : [];
        const adsOf = (id: string) => [...state.objects.values()].filter((o) => o.type === "ad" && o.adset_id === id && o.status !== "DELETED").length;
        const total = 1 + sets.length + (obj.type === "campaign" ? sets.reduce((n, s) => n + adsOf(s.id), 0) : obj.type === "adset" ? adsOf(obj.id) : 0);
        if (total >= 3)
          return [400, graphError(100, "Invalid parameter", { error_subcode: 1885194, error_user_title: "Copy request is too large", error_user_msg: "The number of ad objects you are trying to copy at this time is too large. The total number of ads, ad sets, and campaigns to copy at once must be fewer than 3." })];
      }
      if (obj.type === "campaign") {
        const copy = clone(obj, {}, true);
        if (deep) {
          for (const set of [...state.objects.values()].filter((o) => o.type === "adset" && o.campaign_id === obj.id && o.status !== "DELETED")) {
            const setCopy = clone(set, { campaign_id: copy.id }, false);
            for (const ad of [...state.objects.values()].filter((o) => o.type === "ad" && o.adset_id === set.id && o.status !== "DELETED")) clone(ad, { campaign_id: copy.id, adset_id: setCopy.id }, false);
          }
        }
        return [200, { copied_campaign_id: copy.id }];
      }
      if (obj.type === "adset") {
        const campaignId = params.campaign_id ?? obj.campaign_id;
        const copy = clone(obj, { campaign_id: campaignId }, true);
        const ads: string[] = [];
        if (deep) {
          for (const ad of [...state.objects.values()].filter((o) => o.type === "ad" && o.adset_id === obj.id && o.status !== "DELETED")) ads.push(clone(ad, { campaign_id: campaignId, adset_id: copy.id }, false).id);
        }
        return [200, { copied_adset_id: copy.id, ad_object_ids: ads.map((id) => ({ ad_object_type: "ad", source_id: "", copied_id: id })) }];
      }
      const adset = params.adset_id ? state.objects.get(String(params.adset_id)) : undefined;
      const copy = clone(obj, adset ? { adset_id: adset.id, campaign_id: adset.campaign_id } : {}, true);
      return [200, { copied_ad_id: copy.id }];
    }
    if (method === "GET" && !edge) return [200, strip(obj)];
    if (method === "POST" && !edge) {
      for (const [k, v] of Object.entries(params)) obj[k] = json(k) ?? v;
      // Swapping an ad's creative: Meta then reports the new creative's id and thumbnail.
      if (obj.type === "ad" && params.creative) {
        const next = state.objects.get((obj.creative as { creative_id?: string })?.creative_id ?? "");
        if (!next) return [400, graphError(100, "Invalid parameter", { error_user_title: "Creative not found", error_user_msg: "The ad's creative does not exist." })];
        obj.creative = { id: next.id, thumbnail_url: next.thumbnail_url };
      }
      if (params.status) obj.effective_status = params.status === "ACTIVE" ? "ACTIVE" : params.status;
      if (params.status && obj.type !== "ad") {
        for (const child of state.objects.values()) {
          if (child.type === "ad" && (child.adset_id === obj.id || child.campaign_id === obj.id) && child.status === "ACTIVE") {
            child.effective_status = params.status === "PAUSED" ? (obj.type === "adset" ? "ADSET_PAUSED" : "CAMPAIGN_PAUSED") : "ACTIVE";
          }
        }
      }
      return [200, { success: true }];
    }
    if (method === "DELETE") {
      obj.status = "DELETED";
      obj.effective_status = "DELETED";
      // Like Meta: a campaign's ad sets and ads, and an ad set's ads, are deleted with it.
      for (const child of state.objects.values()) {
        if ((child.type === "adset" || child.type === "ad") && (child.campaign_id === obj.id || child.adset_id === obj.id)) {
          child.status = "DELETED";
          child.effective_status = "DELETED";
        }
      }
      return [200, { success: true }];
    }
    return [400, graphError(100, `Unsupported ${method} request on ${path}`)];
  }

  function strip(o: Obj) {
    const { type: _type, ...rest } = o;
    void _type;
    return rest;
  }

  async function readBody(req: IncomingMessage) {
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c as Buffer);
    const raw = Buffer.concat(chunks);
    const type = req.headers["content-type"] ?? "";
    if (type.includes("multipart/form-data")) {
      const form = await new Response(raw, { headers: { "content-type": type } }).formData();
      const out: Record<string, string> = {};
      for (const [k, v] of form.entries()) {
        if (typeof v === "string") out[k] = v;
        else {
          out.filename = v.name;
          out.bytes = createHash("md5").update(Buffer.from(await v.arrayBuffer())).digest("hex");
          if (k === "video_file_chunk") out.chunk_size = String(v.size);
        }
      }
      return out;
    }
    if (type.includes("application/json")) return JSON.parse(raw.toString() || "{}") as Record<string, string>;
    return Object.fromEntries(new URLSearchParams(raw.toString()));
  }

  async function onRequest(req: IncomingMessage, res: ServerResponse) {
    const url = new URL(req.url ?? "/", "http://fake");
    const send = (status: number, body: unknown, headers: Record<string, string> = {}) => {
      res.writeHead(status, { "content-type": "application/json", ...headers });
      res.end(JSON.stringify(body));
    };

    origin = `http://${req.headers.host ?? "127.0.0.1"}`;
    const video = /^\/__fake\/video\/\d+\.mp4$/.test(url.pathname);
    if (video) {
      // Browsers fetch video in ranges; answer them like a CDN.
      const range = /bytes=(\d*)-(\d*)/.exec(req.headers.range ?? "");
      const start = range?.[1] ? Number(range[1]) : 0;
      const end = range?.[2] ? Math.min(Number(range[2]), SAMPLE_MP4.length - 1) : SAMPLE_MP4.length - 1;
      res.writeHead(range ? 206 : 200, { "content-type": "video/mp4", "accept-ranges": "bytes", "content-length": String(end - start + 1), ...(range ? { "content-range": `bytes ${start}-${end}/${SAMPLE_MP4.length}` } : {}) });
      return void res.end(SAMPLE_MP4.subarray(start, end + 1));
    }
    if (url.pathname === "/__fake/preview") {
      const ad = state.objects.get(url.searchParams.get("ad") ?? "");
      const esc = (t: string) => t.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      return void res.end(
        `<!doctype html><html lang="en"><title>Preview</title><body style="margin:0;font:13px sans-serif;background:#fff;color:#111"><p style="padding:12px">Fake Graph preview · ${esc(url.searchParams.get("format") ?? "")}</p><p style="padding:0 12px">${esc(String(ad?.name ?? "Unknown ad"))}</p></body></html>`,
      );
    }

    if (url.pathname.startsWith("/__fake/")) {
      const body = req.method === "POST" ? await readBody(req) : {};
      if (url.pathname === "/__fake/reset") {
        state = initialState();
        reports.clear();
        return send(200, { ok: true });
      }
      if (url.pathname === "/__fake/refuse-image-asset-feed") {
        const at = (body as { at?: string }).at;
        state.refuseImageAssetFeed = at === "creative" || at === "ad" ? at : null;
        return send(200, { ok: true });
      }
      if (url.pathname === "/__fake/app-mode") {
        state.appMode = (body as { mode?: string }).mode === "development" ? "development" : "live";
        return send(200, { ok: true });
      }
      if (url.pathname === "/__fake/refuse-feature") {
        state.refusedFeatures.add(String((body as { key?: string }).key));
        return send(200, { ok: true });
      }
      if (url.pathname === "/__fake/fail") {
        const b = body as unknown as { match: string; status?: number; error: Record<string, unknown>; times?: number };
        state.failures.push({ match: new RegExp(b.match), status: b.status ?? 400, error: b.error, times: b.times ?? 1 });
        return send(200, { ok: true });
      }
      return send(200, { objects: [...state.objects.values()], failures: state.failures.length });
    }

    const auth = req.headers.authorization ?? "";
    if (!auth.startsWith(`Bearer ${FAKE_TOKEN_PREFIX}`)) {
      return send(400, graphError(190, "Invalid OAuth access token - Cannot parse access token", { error_subcode: 463 }));
    }

    const path = url.pathname.replace(/^\/v\d+\.\d+\/?/, "");
    const params = { ...Object.fromEntries(url.searchParams), ...(req.method === "POST" ? await readBody(req) : {}) };
    if (!params.appsecret_proof) return send(400, graphError(100, "appsecret_proof required"));

    const signature = `${req.method} ${path}`;
    const failure = state.failures.find((f) => f.match.test(signature));
    if (failure) {
      failure.times -= 1;
      if (failure.times <= 0) state.failures.splice(state.failures.indexOf(failure), 1);
      return send(failure.status, { error: { type: "OAuthException", fbtrace_id: "FAKEforced", ...failure.error } });
    }

    const [status, body] = handle(req.method ?? "GET", path, params);
    const account = /^act_\d+/.exec(path)?.[0] ?? params.account_id;
    const usage: Record<string, string> = account
      ? { "x-ad-account-usage": JSON.stringify({ acc_id_util_pct: 3.2, reset_time_duration: 0, ads_api_access_tier: "development_access" }) }
      : {};
    send(status, body, usage);
  }

  const server: Server = createServer((req, res) => {
    onRequest(req, res).catch((e: unknown) => {
      res.writeHead(500, { "content-type": "application/json" });
      res.end(JSON.stringify(graphError(1, `Fake Graph crashed: ${(e as Error).message}`)));
    });
  });

  return {
    server,
    listen(port = 0) {
      return new Promise<string>((resolve) => {
        server.listen(port, "127.0.0.1", () => {
          const address = server.address();
          resolve(`http://127.0.0.1:${typeof address === "object" && address ? address.port : port}`);
        });
      });
    },
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
    get objects() {
      return state.objects;
    },
  };
}
