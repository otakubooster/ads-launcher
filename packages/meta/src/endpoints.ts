import type { MetaClient } from "./client";
import { GRAPH_HOST, REQUIRED_PERMISSIONS, graphHost } from "./config";
import { MetaApiError } from "./errors";

/** Typed wrappers for the calls in docs/spec.md → Read and sync. Creates arrive with the launch runner. */

export type PermissionGrant = { permission: string; status: "granted" | "declined" | "expired" };

export async function getTokenPermissions(client: MetaClient) {
  const res = await client.get<{ data: PermissionGrant[] }>("me/permissions");
  return res.data;
}

/** Required permissions the token lacks, in the spec's order. */
export function missingPermissions(grants: PermissionGrant[]) {
  const granted = new Set(grants.filter((g) => g.status === "granted").map((g) => g.permission));
  return REQUIRED_PERMISSIONS.filter((p) => !granted.has(p));
}

export type GraphAdAccount = {
  id: string;
  name: string;
  currency: string;
  timezone_name: string;
  account_status: number;
  /** Lifetime spend in the account currency's minor unit, as a string. */
  amount_spent: string;
};

const AD_ACCOUNT_FIELDS = "id,name,currency,timezone_name,account_status,amount_spent";

/** Owned and client ad accounts of one Business Manager, deduplicated. */
export async function listBusinessAdAccounts(client: MetaClient, businessId: string) {
  const byId = new Map<string, GraphAdAccount>();
  for (const edge of ["owned_ad_accounts", "client_ad_accounts"]) {
    for await (const account of client.paginate<GraphAdAccount>(`${businessId}/${edge}`, {
      fields: AD_ACCOUNT_FIELDS,
      limit: 200,
    })) {
      byId.set(account.id, account);
    }
  }
  return [...byId.values()];
}

export type GraphPage = { id: string; name: string };
export type GraphInstagramAccount = { id: string; username: string };
export type GraphPixel = { id: string; name: string };

export async function listOwnedPages(client: MetaClient, businessId: string) {
  return collect(client.paginate<GraphPage>(`${businessId}/owned_pages`, { fields: "id,name", limit: 200 }));
}

/** Pages another business shares with this one (partner access), usable in ads like owned ones. */
export async function listClientPages(client: MetaClient, businessId: string) {
  return collect(client.paginate<GraphPage>(`${businessId}/client_pages`, { fields: "id,name", limit: 200 }));
}

/** Every Page this ad account may run ads for: what Ads Manager lists under "Facebook Page". */
export async function listPromotePages(client: MetaClient, adAccountId: string) {
  return collect(client.paginate<GraphPage>(`${adAccountId}/promote_pages`, { fields: "id,name", limit: 200 }));
}

export async function listInstagramAccounts(client: MetaClient, adAccountId: string) {
  return collect(
    client.paginate<GraphInstagramAccount>(`${adAccountId}/instagram_accounts`, { fields: "id,username", limit: 200 }),
  );
}

export async function listPixels(client: MetaClient, adAccountId: string) {
  return collect(client.paginate<GraphPixel>(`${adAccountId}/adspixels`, { fields: "id,name", limit: 200 }));
}

/**
 * Pause or activate a campaign, ad set or ad. Activation is a separate,
 * confirmed action in the app; callers write change_log before and after.
 */
export function setStatus(client: MetaClient, objectId: string, status: "ACTIVE" | "PAUSED", adAccountId: string, opts: { interactive?: boolean } = {}) {
  return client.post<{ success: boolean }>(objectId, { status }, { accountId: adAccountId, interactive: opts.interactive });
}

/** Deletes a campaign, ad set or ad on Meta (its ad sets and ads go with it). Can't be undone. */
export function deleteObject(client: MetaClient, objectId: string, adAccountId: string) {
  return client.delete<{ success: boolean }>(objectId, undefined, { accountId: adAccountId, interactive: true });
}

/** Budgets are in the account currency's minor unit (cents). */
export function setDailyBudget(client: MetaClient, objectId: string, dailyBudgetMinor: number, adAccountId: string, opts: { interactive?: boolean } = {}) {
  if (!Number.isInteger(dailyBudgetMinor) || dailyBudgetMinor <= 0) {
    throw new MetaApiError({ kind: "guard", message: "Daily budget must be a positive whole number of minor units" });
  }
  return client.post<{ success: boolean }>(objectId, { daily_budget: dailyBudgetMinor }, { accountId: adAccountId, interactive: opts.interactive });
}

/**
 * The iframe in a preview body from GET /{ad}/previews, checked before a browser gets it:
 * only Meta's own preview pages over https (or the fake Graph server outside production).
 */
export function previewFrame(body: string): { src: string; width: number; height: number } | null {
  const raw = /\bsrc="([^"]+)"/.exec(body)?.[1]?.replace(/&amp;/g, "&");
  if (!raw) return null;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  const meta = url.protocol === "https:" && (url.hostname === "facebook.com" || url.hostname.endsWith(".facebook.com"));
  const fake = graphHost() !== GRAPH_HOST && url.origin === new URL(graphHost()).origin;
  if (!meta && !fake) return null;
  const size = (k: string) => Number(new RegExp(`\\b${k}="(\\d+)"`).exec(body)?.[1]) || null;
  return { src: url.toString(), width: size("width") ?? 320, height: size("height") ?? 568 };
}

async function collect<T>(items: AsyncIterable<T>) {
  const out: T[] = [];
  for await (const item of items) out.push(item);
  return out;
}
