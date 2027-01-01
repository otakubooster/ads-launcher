# Fahd Ads Launcher

Read docs/spec.md before every task. It is the source of truth.

## Stack
Next.js App Router + TypeScript (strict), Tailwind + shadcn/ui, Radix Colors,
TanStack Table/Query/Virtual, Recharts, Supabase (Postgres, Auth, Storage, Realtime),
Drizzle ORM, BullMQ + Redis worker, pnpm workspaces, Vitest, Playwright.

## Rules
- All Meta calls go through packages/meta. Never call graph.facebook.com anywhere else.
- Every Meta create uses status PAUSED.
- Never log, return or send access tokens to the browser. Decrypt only in server code.
- Every write to Meta appends a change_log row (before, after, Meta response).
- Throttle: one queue per ad account, concurrency 1, max 2 writes/s, pause at 75% usage.
- Max 3 retries. Never retry validation (100) or permission (10, 200, 294) errors.
- Money is stored in minor units (cents); format only in the UI.
- UI follows the design system: Radix slate + iris, Inter with tabular numbers,
  13px table text, 40px rows, 1px borders, shadows only on floating layers.
- Every screen ships loading (skeleton), empty and error states, in light and dark.

## Commands
pnpm dev · pnpm worker · pnpm db:migrate · pnpm test · pnpm e2e · pnpm lint

## Definition of done
Types, lint and tests pass. The feature works against the test ad account with
everything created paused. Screens checked in light and dark against the spec.

## Implementation notes (kept up to date by each session)
- Design tokens live in apps/web/app/globals.css. The Tailwind default palette, type
  scale and radii are reset; only Radix scales (slate, iris, grass, red, amber, blue)
  and the spec's named sizes exist: text-label 12, text-ui 13, text-body 14,
  text-section 16, text-title 20, text-kpi 28; rounded-control 6, rounded-card 8,
  rounded-dialog 12; shadow-float for floating layers only.
- shadcn-style components are hand-written in apps/web/components/ui on the
  `radix-ui` package. Keep new ones on the same tokens.
- Navigation and keyboard shortcuts are defined once in apps/web/lib/nav.ts.
- Number, money and date formatting: apps/web/lib/format.ts and lib/date-range.ts.
- Database (packages/db): Drizzle schema in src/schema, one file per domain. RLS
  policies sit next to each table, built from helpers in src/schema/_shared.ts
  (membersCanRead, rolesCanWrite, hasRole). Shared column sets are factories
  (`...base()`), because Drizzle column builders must not be shared between tables.
- Migrations: change the schema, then `pnpm db:generate`. Functions, triggers, views and
  grants go in hand-written migrations (`drizzle-kit generate --custom`): 0000 holds the
  `app.*` helpers policies call; 0002 holds triggers, column grants and metric views.
- Two ways to query: `createDb()` is privileged (worker and system writes, no RLS);
  `withUser(db, userId, fn)` runs as Supabase's `authenticated` role, so RLS applies.
  Use withUser for everything a signed-in member triggers.
- meta_connections.token_ciphertext / token_iv are not selectable by `authenticated`.
  Never `.returning()` all columns from that table inside withUser.
- ad_accounts: members may only update max_daily_budget, approval_threshold and
  launch_enabled (column grants); everything else comes from Meta sync.
- change_log is append-only for every role (trigger), the service role included.
- Metric views (ad/adset/campaign/account_insights_daily) sum before dividing;
  CPA and CPM come out in minor units, and division by zero gives null.
- Meta (packages/meta): `createMetaClient({ accessToken, appSecret, onUsage })` is the only
  way to call Graph. It sends the token as a Bearer header (never in URLs or logs), signs
  with appsecret_proof, parses usage headers, retries per the spec and throws
  MetaApiError (kind, code, userTitle/userMessage, retryAfterMs, ambiguous).
  describeMetaError() gives UI copy (title, detail, fix).
- The client refuses any create (campaigns, adsets, ads, copies) that is not PAUSED,
  including inside batches. Activation is a separate POST /{id} with status ACTIVE.
- Throttle (packages/meta/src/throttle.ts) is per process. The worker must also use one
  BullMQ queue per ad account with concurrency 1, and feed onUsage into api_usage.
- A write that times out is `ambiguous`: look the object up by name before retrying.
- Meta tests replay fixtures in packages/meta/test/fixtures (Meta's response format)
  with a fake clock; CI never calls Meta.
- packages/core holds the Meta ↔ database services both the web app and the worker use
  (clientForConnection, syncConnectionAssets, verifyConnection, …). Pass it a privileged
  db; check the member's role in the caller first.
- Auth (apps/web/lib/server/auth.ts): Supabase email + password with TOTP (aal2) for
  owners and admins; DEV_AUTH=1 swaps in a seeded-member picker outside production.
  Pages call requireSession(); server actions call requireRole(...) and then write
  through asUser() so RLS checks the same rule again. Wrap actions in runAction() for
  {ok, message} / {ok: false, error: {title, detail, fix}} results.
- meta_assets (pages, Instagram accounts, pixels) is the one table beyond the spec's
  data model; new tables need the updated_at trigger in a custom migration (see 0004).
- Fake Graph API (packages/meta/src/testing/fake-graph.ts, `pnpm fake-meta`): stateful,
  Meta's response format, forced errors via POST /__fake/fail. META_GRAPH_HOST points the
  client at it; ignored in production.
- E2E: Playwright starts the fake Graph server and `next dev` with DEV_AUTH; global-setup
  recreates E2E_DATABASE_URL. Use e2e/helpers.ts signIn() and ensureConnected().
- Worker (apps/worker): one BullMQ queue per ad account (`account-<uuid>`, concurrency 1,
  limiter 2/s). Scheduler jobs: tick every 15 min (objects + today's insights), assets daily,
  28-day async backfill nightly. processAccountJob() maps Meta errors: auth marks the
  connection broken, final kinds throw UnrecoverableError, rate limits back off by
  retryAfterMs. Without REDIS_URL the web app runs syncs inline (dev, e2e).
- Ads table: data from lib/server/ads.ts (sums per range in SQL; ratios in lib/metrics.ts,
  same definitions as the views). Scope and dates live in the URL (lib/filters.ts); selection
  on campaigns/ad sets is the `campaigns` / `adsets` param that filters the next level.
  Rows are memoized and virtualized; keep per-row components light (RowSwitch, no Radix
  tooltips in rows).
- Drizzle spreads JS arrays into ($1, $2…); pass uuid lists as one '{…}'::uuid[] literal
  (see anyOf in lib/server/ads.ts).
- Every Meta write from the UI goes through `logged()` in app/(app)/ads/actions.ts or the
  same pattern: one change_log row with before, after and Meta's response, also on failure.
- Charts: never a dual-axis chart. Two measures → two aligned charts with a shared x axis
  and syncId (see components/dashboard/trend-chart.tsx). One iris-9 series per chart; the
  comparison period is dashed slate-9 (slate-8 fails 3:1 contrast) with a legend. Give
  every chart an sr-only table. Axis money uses formatMoneyAxis.
- Mixed currencies convert to REPORTING_CURRENCY with packages/core/src/fx.ts (FX_RATES env,
  Redis cache, ECB via frankfurter). Unconvertible accounts are excluded and named, never guessed.
- Creatives: browser → storage directly (signed PUT, sha256 via hash-wasm in 8 MB slices,
  poster frame from <video>), then finishUpload checks the stored size and inserts the row.
  Storage adapter in packages/core/src/storage.ts (supabase | local). Never route uploads
  through proxy.ts: middleware caps bodies at 10 MB (api/files is excluded from its matcher).
- Meta media: uploadCreativeToAccount() caches per account in creative_uploads, dedupes by
  sha256, sends images as multipart, videos by signed file_url (Supabase) or Meta's chunked
  protocol (local), polls until ready and keeps the preferred thumbnail (video ads need it).
- Client components import browser-safe code from `@fahd/shared/creatives`, never the
  package root (it exports node:crypto token encryption).
- Presets are unique per brand × market × language × ad account (0014); savePreset refuses a duplicate with a UserError,
  and preset pickers label each one "brand · market · language — account".
  The preset form's Facebook page list = Pages of the ad account's own connection (owned/client, adAccountId null) plus
  its promote_pages. Pages only on a personal profile, or not assigned to the system user, are invisible to the token.
- Advantage+ enhancements: every creative sends all of ALL_CREATIVE_FEATURE_KEYS (@fahd/shared/meta-options, incl.
  site_extensions = site links / Website highlights) as OPT_OUT unless a CREATIVE_FEATURES toggle is on, plus
  contextual_multi_ads OPT_OUT (core creativeFeatureSpec; editAdCopy does the same). A missing key means Meta's default,
  and several are on by default. The runner drops a key Meta refuses (and, given Meta's full accepted list, every key
  not in it) and resends; MAX_ROUNDS 30.
- Flexible ads (Ads Manager's Flexible format): DraftCreativeGroup.flexible / EditorAd.flexible, 2–10 images and videos
  (MAX_FLEXIBLE_MEDIA). The runner makes a standard single-format creative from the first file and sends every file,
  ≤5 texts per type and the CTA as creative_asset_groups_spec on POST /ads (core flexibleAssetGroups). Meta allows it
  only in Sales / App promotion campaigns: publishEditor and submitLaunch refuse an existing campaign with another
  objective. Bulk launcher: "Make a Flexible ad" merges rows, Split undoes it. A single ad warns about files it can't show.
- Presets: naming_template_id is the campaign template; adset_/ad_naming_template_id the
  other levels. Naming engine: @fahd/shared/naming (renderName collapses separators
  around empty tokens, caps at 400 chars). testPreset() in core checks each ID and the
  token's permissions; cloneAdsetTemplate() reads a live ad set from Meta.
- Shared choice lists (Advantage+ creative features, CTAs, conversion events, copy limits,
  default UTMs) live in @fahd/shared/meta-options.
- Zod: optional ids from forms use z.union([z.uuid(), z.literal("")]).optional() so a
  missing field and an empty one both mean null.
- DB tests run on PGlite (in-memory Postgres) with supabase-shim.sql; test/helpers.ts
  has asUser / asServiceRole, which always roll back. No database server needed.
- Launch: the draft lives in launches.structure (LaunchDraft, @fahd/shared/launch-plan).
  buildPlan(draft, ctx) is pure and runs in the builder (contextFor in components/launch/
  builder.tsx) and again in submitLaunch on the server (planContext); both must agree.
  Names are unique within a parent so retries can find objects by name.
- Runner (packages/core/src/launch.ts): createLaunchItems writes the campaign → ad set →
  creative → ad tree with idempotency keys `<launchId>:<level>:<key>`; runLaunch walks it
  (media first, creatives + ads batched 25 pairs per /batch), adopts objects found by name
  after an attempt, stops on auth/policy/permission and fails only the subtree otherwise.
  Activation (Create & activate) is a separate pass after every item is done.
  resetFailedItems() puts failed items back to pending for "Retry failed items".
- Builder UI: components/launch/*. Autosave 600 ms after the last edit; changing preset goes
  through changePreset() and remounts the builder (key = presetId). Create buttons sit in the
  sticky summary on the Review step. Phone previews are approximate, not Meta's renderer.
- Launch log (lib/server/launches.ts, components/launch/launch-log.tsx): polls with
  router.refresh() every 2 s while a launch is queued or running (works without Supabase
  Realtime). Runner errors are stored as "title\ndetail\nfix" and shown on three lines.
  Retry failed items = resetFailedItems + a new queue job (job id needs a suffix: the first
  run's job still holds the launch id). Activate all = activateLaunch() in core (ads, then
  new ad sets, then a new campaign; change_log per write, also on failure; sets
  structure.activatedAt). Duplicate copies the draft without activateAfter/activatedAt.
- Guardrails (packages/core/src/guardrails.ts): evaluateGuardrails() is pure (account max
  blocks everyone; buyer step > users.max_budget_change_pct (default 30) blocks; buyer increase above the
  approval threshold → approval_requests). Web callers go through lib/server/guard.ts
  (guardActivate, guardBudget, guardLaunchActivation) before any spend-raising write;
  pauses and cuts never wait. Approving re-checks the max and runs the change as the
  approver (change_log carries approvalRequestId and requestedBy).
- Kill switch: app_settings key "kill_switch" (owner-only RLS). The worker delays every job
  while it is on; runLaunch checks it between steps (inline runs too). assertNotKilled()
  guards UI writes that add spend or send to Meta. Shell shows a red banner.
- Alerts (packages/core/src/alerts.ts): sendAlert() emails owners through Resend once per
  dedupe_key (alerts table) and never throws. Raised by markConnectionBroken, asset sync
  (account_status ≠ 1), policy error 368, and a launch that finishes Failed.
- Throw UserError(title, detail, fix) for copy written for people; runAction shows it as is.
- Relative times in client components use <TimeAgo> (suppresses server/client drift).
- e2e/ui-audit.spec.ts runs axe (WCAG 2.2 AA) on every screen in light and dark, last in
  file order so screens have data. Keep it green: charts inside aria-hidden wrappers need
  accessibilityLayer={false}; a <dl> group may only hold dt/dd; white text needs ≥4.5:1
  (the destructive button is soft red for that reason).
- Destructive actions confirm through useConfirm() (components/ui/confirm.tsx), never
  window.confirm/prompt. Route skeletons come from components/skeletons.tsx.
- Buyers' max budget step is per member (users.max_budget_change_pct, default 30); the
  budget popover shows it and the server enforces it.
- Below 768 px launching is desktop-only (components/launch/desktop-only.tsx).
- e2e signIn() retries: the first sign-in after a code change can hit next dev while it is
  still compiling the server action and bounce back to /login.
- Monitoring-only deploys (Vercel, no worker): NEXT_PUBLIC_LAUNCH_FEATURES≠1 hides the launch
  pages (lib/features.ts; proxy.ts redirects them). /api/cron/sync (CRON_SECRET as Bearer or
  ?key=) runs scheduledSync() from core; cron-job.org calls it every 15 min, Vercel Cron daily
  with ?mode=daily. The shell auto-syncs on open when data is older than
  NEXT_PUBLIC_AUTO_SYNC_MINUTES. apps/web/vercel.json runs migrations before next build;
  drizzle.config.ts turns the pooler's 6543 URL into the 5432 session URL for them.
  OWNER_EMAIL bootstraps the first owner on first Supabase sign-in. Guide: docs/deploy-vercel.md.
- requireSession() calls connection() so signed-in pages are never prerendered.
- Ads Manager columns: insights_daily also stores add_to_cart, checkouts, results (count of
  the ad set's optimization event, resultType() in @fahd/shared/meta-options) and every
  action in `actions` jsonb. Insights use use_unified_attribution_setting so numbers follow
  each ad set's attribution, like Ads Manager. Reach is unique per range, so it's fetched
  live per account × level × range (core fetchReach, cached 15 min in lib/server/reach.ts);
  frequency = impressions ÷ reach. Ends / Attribution setting / Bid strategy come from the
  mirror's raw JSON. Default column set is "Ads Manager" (PRESETS.adsManager).
- /api/cron/sync?mode=backfill&days=30 re-pulls history after metrics are added.
- Launching on Vercel: storage driver "s3" (packages/core/src/storage.ts, SigV4 presign, no SDK)
  for R2. runLaunch({ deadline }) yields "running" when out of time (first unit always runs;
  ready uploads load without counting); videos use uploadCreativeToAccount({ noWait }) and are
  re-checked next step. /api/launch/step runs ~40 s per call under a lease
  (launches.lease_until), then calls itself; kickLaunch() starts it (inline without
  CRON_SECRET); the cron resumes stalledLaunches(). Plans error above 50 ads per ad set.
- Ads Manager parity: Duplicate = core duplicateObject() via Meta /copies (deep copy, " - Copy" suffix,
  status_option PAUSED, destination in the same account only); components/table/duplicate-dialog.tsx.
  Edit = core editObject()/loadEditable() (name, ad set end_time, bid_amount / ROAS floor, countries
  and ages merged into Meta's full targeting; only changed fields are sent); status and budgets keep
  their own guarded actions. components/table/edit-dialog.tsx, row action + bulk bar (one row).
  Ad text: core loadAdCopy/editAdCopy read the creative live from Meta, post a new creative with the
  same media (object_story_spec or asset_feed_spec, up to 5 options) and swap it onto the ad; posts
  (object_story_id) and other formats are read-only.
- Ad preview (components/table/ad-preview.tsx, Edit ad window + drawer Creative tab): core loadAdMedia() reads the creative
  (video_data, asset_feed_spec videos/images, creative.video_id) plus the ad's creative_asset_groups_spec (Flexible; a refusal
  means none), then GET /{video}?fields=source,picture,length per video. `source` is Meta's signed CDN file (no token); null when
  Meta won't share it (a Page's post video) → poster + "Watch in Meta's preview". loadAdPreview() = GET /{ad}/previews; the iframe
  src only passes previewFrame() (https *.facebook.com, or the fake Graph outside production). Fake seeds hook1 (one video) and
  hook2 (two size versions) with videos in their own id range (24…), so other seeded ids and insights don't shift.
- Campaign editor (Create campaign): @fahd/shared/editor holds EditorDoc (campaign → ad sets → ads,
  each with its own settings) + validateEditor/editorToPlan; stored as launches.structure.editor
  (isEditorLaunch). /create/[id] (components/editor/*) autosaves through saveEditor; publishEditor
  validates again, createLaunchItems with per-object settings (core campaignParams/adsetParams), then
  the normal runner and launch log. /launch/[draftId] redirects editor drafts to /create/[id].
- New ad sets in an existing campaign: EditorCampaign.existing ({id, metaId, name, campaignBudget, bidStrategy});
  effectiveCampaign() applies its budget mode, and editorToPlan emits source "existing" (no campaign created).
  publishEditor re-reads it from meta_campaigns (live, same ad account as the preset). Ads table campaign rows have
  "Create ad set" → createAdsetDraft(campaignId, presetId?) (asks for a preset when several fit the account); so does
  the toolbar Create on the Ad sets tab when exactly one campaign is selected.
- New ads in an existing ad set: EditorAdset.existing ({id, metaId, name}) → plan source "existing", no settings
  (the editor shows it read-only, no Duplicate; changing the campaign releases it). createAdDraft(adsetId, presetId?)
  from the Ads table ("Create ad" on ad set rows, and the toolbar on the Ads tab with one ad set selected) opens the
  editor on the new ad. publishEditor re-checks each existing ad set is live and inside the chosen campaign.
- Existing posts (Ads Manager's "Use existing post"): parsePostId() in @fahd/shared/launch-plan reads IDs, PageID_PostID,
  /<page>/posts/<id> and story_fbid links; pfbid/share/video links can't be resolved without Meta and are refused with
  instructions. Editor ads (setup "existing_post", URL parameters + Advantage+ still apply) and the bulk launcher
  ("Use existing posts" in Creatives: one ID per line → groups with postId, format "post") both send object_story_id.
- Dates: ?range= is a preset id or a custom "YYYY-MM-DD..YYYY-MM-DD" (lib/date-range parseCustomRange,
  Filters.preset "custom"). The picker (components/shell/date-range-picker.tsx) drafts until Update.
  ad_accounts.insights_synced_since marks how far back insights go (set by syncInsights/backfillInsights);
  ranges reaching earlier show HistoryBanner → loadHistoryAction → core loadInsightsHistory (30-day chunks,
  ~45 s per click).
