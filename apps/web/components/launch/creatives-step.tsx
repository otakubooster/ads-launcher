"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { CloudUpload, Film, ImagePlus, Images, LayoutGrid, MessageSquareText, Split, Trash2, TriangleAlert, Upload } from "lucide-react";
import { toast } from "sonner";
import { updateTags, uploadToAccounts } from "@/app/(app)/creatives/actions";
import { UploadDialog } from "@/components/creatives/creatives-view";
import { EmptyState } from "@/components/empty-state";
import { Badge, StatusDot } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input, Textarea } from "@/components/ui/input";
import { groupLibrary, ratioLabel } from "@/lib/creative-groups";
import type { CreativeItem } from "@/lib/server/creatives";
import { cn } from "@/lib/utils";
import { groupFiles, type Ratio } from "@fahd/shared/creatives";
import { MAX_FLEXIBLE_MEDIA, parsePostId, type DraftCreativeGroup } from "@fahd/shared/launch-plan";
import type { StepProps } from "./builder";

export type LibraryGroup = { id: string; key: string; items: CreativeItem[]; lead: CreativeItem; ratios: string[] };

const RATIO_ORDER = ["9:16", "4:5", "1:1", "16:9"];

export function libraryGroups(library: CreativeItem[], brandId?: string): LibraryGroup[] {
  // Per brand, and only files whose names say their sizes pair up (lib/creative-groups).
  return groupLibrary(library.filter((c) => !brandId || c.brandId === brandId)).map(({ id, name, items }) => {
    const sorted = [...items].sort((a, b) => RATIO_ORDER.indexOf(a.ratio ?? "") - RATIO_ORDER.indexOf(b.ratio ?? ""));
    return { id, key: name, items: sorted, lead: sorted[0]!, ratios: sorted.map((i) => ratioLabel(i.ratio)) };
  });
}

/** Meta media library state for this account: every file must be ready before ads attach to it. */
function metaState(items: CreativeItem[], accountId: string): { tone: "positive" | "info" | "negative" | "neutral"; label: string } {
  const states = items.map((i) => i.uploads.find((u) => u.adAccountId === accountId)?.status);
  if (states.some((s) => s === "error")) return { tone: "negative", label: "Upload failed" };
  if (states.every((s) => s === "ready")) return { tone: "positive", label: "Ready in Meta" };
  if (states.some((s) => s === "uploading" || s === "processing" || s === "pending")) return { tone: "info", label: "Processing" };
  return { tone: "neutral", label: "Uploads at launch" };
}

export function CreativesStep({ data, library, draft, update }: StepProps) {
  const router = useRouter();
  const [picking, setPicking] = React.useState(false);
  const [uploading, setUploading] = React.useState(false);
  const [sending, setSending] = React.useState(false);
  const [posting, setPosting] = React.useState(false);
  const [combining, setCombining] = React.useState(false);
  const byId = React.useMemo(() => new Map(library.map((c) => [c.id, c])), [library]);
  const groups = draft.creatives.groups;

  const setGroups = React.useCallback(
    (fn: (gs: DraftCreativeGroup[]) => DraftCreativeGroup[]) => update((d) => ({ ...d, creatives: { groups: fn(d.creatives.groups) } })),
    [update],
  );

  const addLibraryGroups = React.useCallback(
    (picked: LibraryGroup[]) =>
      setGroups((gs) => {
        const out = [...gs];
        for (const g of picked) {
          const existing = out.findIndex((x) => x.key === g.key);
          const entry: DraftCreativeGroup = { key: g.key, creativeIds: g.items.map((i) => i.id), angle: g.lead.tags.angle, hook: g.lead.tags.hook ?? g.key, format: g.lead.tags.format };
          if (existing >= 0) out[existing] = { ...out[existing]!, creativeIds: entry.creativeIds };
          else out.push(entry);
        }
        return out;
      }),
    [setGroups],
  );

  const ids = groups.flatMap((g) => g.creativeIds);
  const notReady = ids.filter((id) => byId.get(id)?.uploads.find((u) => u.adAccountId === data.preset.accountId)?.status !== "ready");

  async function sendToMeta() {
    setSending(true);
    const res = await uploadToAccounts(notReady, [data.preset.accountId]);
    setSending(false);
    if (res.ok) toast.success(res.message ?? "Uploading to Meta");
    else toast.error(res.error.title, { description: res.error.detail });
    router.refresh();
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={() => setPicking(true)}>
          <Images /> Pick from library
        </Button>
        <Button onClick={() => setUploading(true)}>
          <Upload /> Upload files
        </Button>
        <Button onClick={() => setPosting(true)}>
          <MessageSquareText /> Use existing posts
        </Button>
        {groups.filter((g) => !g.postId && !g.flexible).length >= 2 && (
          <Button onClick={() => setCombining(true)}>
            <LayoutGrid /> Make a Flexible ad
          </Button>
        )}
        {groups.length > 0 && notReady.length > 0 && (
          <Button variant="ghost" onClick={sendToMeta} disabled={sending}>
            <CloudUpload /> {sending ? "Sending…" : `Send ${notReady.length} ${notReady.length === 1 ? "file" : "files"} to Meta now`}
          </Button>
        )}
        <p className="ml-auto text-label text-slate-11">Files sharing a name stem pair: hook3_9x16.mp4 + hook3_4x5.mp4 = one creative.</p>
      </div>

      {groups.length === 0 ? (
        <EmptyState
          icon={ImagePlus}
          title="No creatives yet"
          description="Pick creatives from the library, drop new files, or use existing posts by their Post ID. Each becomes one ad, with every ratio placed where it fits."
          action={
            <Button variant="primary" onClick={() => setPicking(true)}>
              Pick from library
            </Button>
          }
          className="min-h-60"
        />
      ) : (
        <div className="overflow-hidden rounded-card border border-slate-6">
          <table className="w-full text-ui">
            <thead className="bg-slate-2 text-label text-slate-11">
              <tr className="h-8 text-left">
                <th className="w-16 px-3 font-medium">
                  <span className="sr-only">Preview</span>
                </th>
                <th className="px-3 font-medium">Creative</th>
                <th className="w-32 px-3 font-medium">Angle</th>
                <th className="w-32 px-3 font-medium">Hook</th>
                <th className="w-36 px-3 font-medium">Meta</th>
                <th className="w-10" />
              </tr>
            </thead>
            <tbody>
              {groups.map((g, i) => {
                const files = g.creativeIds
                  .map((id) => byId.get(id))
                  .filter((c): c is CreativeItem => Boolean(c))
                  .sort((a, b) => RATIO_ORDER.indexOf(a.ratio ?? "") - RATIO_ORDER.indexOf(b.ratio ?? ""));
                const lead = files[0];
                const ratios = files.map((f) => ratioLabel(f.ratio));
                const unpaired = !ratios.includes("9:16") || !(ratios.includes("4:5") || ratios.includes("1:1"));
                const state = metaState(files, data.preset.accountId);
                const patch = (p: Partial<DraftCreativeGroup>) => setGroups((gs) => gs.map((x, j) => (j === i ? { ...x, ...p } : x)));
                const persist = () => files.length && void updateTags(g.creativeIds, { ...lead?.tags, angle: g.angle, hook: g.hook });
                if (g.postId)
                  return (
                    <tr key={g.key} className="border-t border-slate-6 align-middle">
                      <td className="px-3 py-2">
                        <div className="flex size-10 items-center justify-center rounded-control bg-slate-3 text-slate-11">
                          <MessageSquareText className="size-4" aria-hidden />
                        </div>
                      </td>
                      <td className="min-w-0 px-3 py-2">
                        <p className="truncate font-medium">Existing post</p>
                        <p className="mt-0.5 truncate font-mono text-label text-slate-11">{g.postId}</p>
                      </td>
                      <td className="px-3 py-2">
                        <Input aria-label={`Angle for ${g.key}`} value={g.angle ?? ""} placeholder="e.g. pain" onChange={(e) => patch({ angle: e.target.value || undefined })} />
                      </td>
                      <td className="px-3 py-2">
                        <Input aria-label={`Hook for ${g.key}`} value={g.hook ?? ""} placeholder={g.key} onChange={(e) => patch({ hook: e.target.value || undefined })} />
                      </td>
                      <td className="px-3 py-2">
                        <StatusDot tone="neutral" label="Uses the post" />
                      </td>
                      <td className="px-1">
                        <Button variant="ghost" size="icon-sm" aria-label={`Remove ${g.key}`} onClick={() => setGroups((gs) => gs.filter((_, j) => j !== i))}>
                          <Trash2 />
                        </Button>
                      </td>
                    </tr>
                  );
                if (g.flexible)
                  return (
                    <tr key={g.key} className="border-t border-slate-6 align-middle">
                      <td className="px-3 py-2">
                        <div className="relative size-10 overflow-hidden rounded-control bg-slate-3">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          {lead && <img src={lead.previewUrl} alt="" className="size-full object-cover" />}
                          <span className="absolute right-0.5 bottom-0.5 rounded-xs bg-black/60 px-0.5 text-[10px] leading-tight text-white tabular-nums">{files.length}</span>
                        </div>
                      </td>
                      <td className="min-w-0 px-3 py-2">
                        <p className="truncate font-medium">{g.key}</p>
                        <p className="mt-0.5 flex flex-wrap items-center gap-1">
                          <Badge>Flexible</Badge>
                          <span className="text-label text-slate-11">
                            {files.length} {files.length === 1 ? "option" : "options"} in one ad
                          </span>
                          {files.length > MAX_FLEXIBLE_MEDIA && <span className="text-label text-red-11">At most {MAX_FLEXIBLE_MEDIA}</span>}
                          {files.length < g.creativeIds.length && <span className="text-label text-red-11">Missing from the library</span>}
                        </p>
                      </td>
                      <td className="px-3 py-2">
                        <Input aria-label={`Angle for ${g.key}`} value={g.angle ?? ""} placeholder="e.g. pain" onChange={(e) => patch({ angle: e.target.value || undefined })} />
                      </td>
                      <td className="px-3 py-2">
                        <Input aria-label={`Hook for ${g.key}`} value={g.hook ?? ""} placeholder={g.key} onChange={(e) => patch({ hook: e.target.value || undefined })} />
                      </td>
                      <td className="px-3 py-2">
                        <StatusDot tone={state.tone} label={state.label} />
                      </td>
                      <td className="px-1">
                        <div className="flex">
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Split ${g.key} into single ads`}
                            title="Split into single ads"
                            onClick={() =>
                              setGroups((gs) => {
                                const taken = new Set(gs.filter((_, j) => j !== i).map((x) => x.key));
                                const parts = libraryGroups(files).map((lg): DraftCreativeGroup => {
                                  let key = lg.key;
                                  for (let n = 2; taken.has(key); n++) key = `${lg.key} (${n})`;
                                  taken.add(key);
                                  return { key, creativeIds: lg.items.map((it) => it.id), angle: lg.lead.tags.angle ?? g.angle, hook: lg.lead.tags.hook ?? key, format: lg.lead.tags.format };
                                });
                                return [...gs.slice(0, i), ...parts, ...gs.slice(i + 1)];
                              })
                            }
                          >
                            <Split />
                          </Button>
                          <Button variant="ghost" size="icon-sm" aria-label={`Remove ${g.key}`} onClick={() => setGroups((gs) => gs.filter((_, j) => j !== i))}>
                            <Trash2 />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                return (
                  <tr key={g.key} className="border-t border-slate-6 align-middle">
                    <td className="px-3 py-2">
                      <div className="relative size-10 overflow-hidden rounded-control bg-slate-3">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        {lead && <img src={lead.previewUrl} alt="" className="size-full object-cover" />}
                        {lead?.kind === "video" && <Film className="absolute right-0.5 bottom-0.5 size-3 text-white drop-shadow" />}
                      </div>
                    </td>
                    <td className="min-w-0 px-3 py-2">
                      <p className="truncate font-medium">{g.key}</p>
                      <p className="mt-0.5 flex flex-wrap items-center gap-1">
                        {ratios.map((r) => (
                          <Badge key={r}>{r}</Badge>
                        ))}
                        {files.length === 0 && <span className="text-label text-red-11">Missing from the library</span>}
                        {files.length > 0 && unpaired && (
                          <span className="inline-flex items-center gap-1 text-label whitespace-nowrap text-amber-11">
                            <TriangleAlert className="size-3" />
                            {ratios.includes("9:16") ? "No 4:5 for Feed" : "No 9:16 for Stories, Reels"}
                          </span>
                        )}
                      </p>
                    </td>
                    <td className="px-3 py-2">
                      <Input aria-label={`Angle for ${g.key}`} value={g.angle ?? ""} placeholder="e.g. pain" onChange={(e) => patch({ angle: e.target.value || undefined })} onBlur={persist} />
                    </td>
                    <td className="px-3 py-2">
                      <Input aria-label={`Hook for ${g.key}`} value={g.hook ?? ""} placeholder={g.key} onChange={(e) => patch({ hook: e.target.value || undefined })} onBlur={persist} />
                    </td>
                    <td className="px-3 py-2">
                      <StatusDot tone={state.tone} label={state.label} />
                    </td>
                    <td className="px-1">
                      <Button variant="ghost" size="icon-sm" aria-label={`Remove ${g.key}`} onClick={() => setGroups((gs) => gs.filter((_, j) => j !== i))}>
                        <Trash2 />
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <LibraryPicker
        open={picking}
        onOpenChange={setPicking}
        library={library}
        brandId={data.preset.brandId}
        brandName={data.preset.brandName}
        chosen={new Set(groups.map((g) => g.key))}
        onPick={(picked) => {
          addLibraryGroups(picked);
          setPicking(false);
        }}
      />
      <FlexibleDialog
        open={combining}
        onOpenChange={setCombining}
        groups={groups.filter((g) => !g.postId && !g.flexible)}
        byId={byId}
        onCombine={(keys) => {
          setGroups((gs) => {
            const picked = gs.filter((g) => keys.includes(g.key));
            const taken = new Set(gs.map((g) => g.key));
            let key = "Flexible";
            for (let n = 2; taken.has(key); n++) key = `Flexible ${n}`;
            const merged: DraftCreativeGroup = { key, creativeIds: picked.flatMap((g) => g.creativeIds), angle: picked[0]?.angle, hook: key.toLowerCase().replace(/\s+/g, "_"), format: "flexible", flexible: true };
            const at = gs.findIndex((g) => keys.includes(g.key));
            const rest = gs.filter((g) => !keys.includes(g.key));
            return [...rest.slice(0, at), merged, ...rest.slice(at)];
          });
          setCombining(false);
        }}
      />
      <PostIdsDialog
        open={posting}
        onOpenChange={setPosting}
        onAdd={(ids) => {
          setGroups((gs) => {
            const taken = new Set(gs.flatMap((g) => (g.postId ? [g.postId] : [])));
            const fresh = ids.filter((id) => !taken.has(id)).map((id): DraftCreativeGroup => ({ key: `post_${id}`, creativeIds: [], postId: id, hook: `post_${id.split("_").pop()}`, format: "post" }));
            return [...gs, ...fresh];
          });
          setPosting(false);
        }}
      />
      <UploadDialog
        open={uploading}
        onOpenChange={setUploading}
        brands={[{ id: data.preset.brandId, name: data.preset.brandName }]}
        onDone={(saved) => {
          // Uploaded files join the launch right away; the refresh brings their previews.
          // This batch grouped by the same rule as the library; names stay unique in the launch.
          setGroups((gs) => {
            const out = [...gs];
            const taken = new Set(out.map((g) => g.key));
            for (const g of groupFiles(saved.map((f) => ({ ...f, ratio: f.ratio as Ratio | null })))) {
              let key = g.key;
              for (let n = 2; taken.has(key); n++) key = `${g.key} (${n})`;
              taken.add(key);
              out.push({ key, creativeIds: g.items.map((f) => f.id), hook: key });
            }
            return out;
          });
          router.refresh();
        }}
      />
    </div>
  );
}

/**
 * Ads Manager's Flexible format, in bulk: the creatives ticked here become one ad with
 * the same text, each file an option Meta shows to the people and placements it suits.
 */
function FlexibleDialog({
  open,
  onOpenChange,
  groups,
  byId,
  onCombine,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  groups: DraftCreativeGroup[];
  byId: Map<string, CreativeItem>;
  onCombine: (keys: string[]) => void;
}) {
  const [selected, setSelected] = React.useState<string[]>([]);
  const files = groups.filter((g) => selected.includes(g.key)).reduce((n, g) => n + g.creativeIds.length, 0);
  const tooMany = files > MAX_FLEXIBLE_MEDIA;
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) setSelected([]);
        onOpenChange(o);
      }}
    >
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Make a Flexible ad</DialogTitle>
          <DialogDescription>
            Tick the creatives to put in one ad. They share its text, and Meta shows each person the image or video and placement likely to work best. Up to {MAX_FLEXIBLE_MEDIA} files; each size of a creative counts.
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-3 px-5 pb-5"
          onSubmit={(e) => {
            e.preventDefault();
            if (selected.length >= 2 && !tooMany) {
              onCombine(selected);
              setSelected([]);
            }
          }}
        >
          <ul className="grid max-h-80 gap-1 overflow-y-auto">
            {groups.map((g) => {
              const lead = g.creativeIds.map((id) => byId.get(id)).find(Boolean);
              const on = selected.includes(g.key);
              return (
                <li key={g.key}>
                  <label className="flex h-12 items-center gap-3 rounded-control px-2 hover:bg-slate-3">
                    <Checkbox checked={on} onChange={() => setSelected((s) => (on ? s.filter((k) => k !== g.key) : [...s, g.key]))} aria-label={`Include ${g.key}`} />
                    <span className="size-9 shrink-0 overflow-hidden rounded-control bg-slate-3">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {lead && <img src={lead.previewUrl} alt="" className="size-full object-cover" />}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-ui font-medium">{g.key}</span>
                    <span className="text-label text-slate-11 tabular-nums">
                      {g.creativeIds.length} {g.creativeIds.length === 1 ? "file" : "files"}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
          <p aria-live="polite" className={cn("text-label", tooMany ? "text-red-11" : "text-slate-11")}>
            {tooMany ? `${files} files: a Flexible ad takes at most ${MAX_FLEXIBLE_MEDIA}.` : selected.length ? `${selected.length} creatives, ${files} files in one ad.` : "Pick at least 2."}
          </p>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={selected.length < 2 || tooMany}>
              Combine into one ad
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Ads Manager's "Use existing post", in bulk: one Post ID (or post link) per line.
 * Each post becomes one ad that keeps its likes, comments and shares.
 */
function PostIdsDialog({ open, onOpenChange, onAdd }: { open: boolean; onOpenChange: (o: boolean) => void; onAdd: (ids: string[]) => void }) {
  const [text, setText] = React.useState("");
  const lines = text.split(/\n/).map((l) => l.trim()).filter(Boolean);
  const parsed = lines.map((line) => ({ line, result: parsePostId(line) }));
  const good = [...new Set(parsed.flatMap((p) => (p.result.ok ? [p.result.id] : [])))];
  const bad = parsed.filter((p) => !p.result.ok);
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) setText("");
        onOpenChange(o);
      }}
    >
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Use existing posts</DialogTitle>
          <DialogDescription>One Post ID or facebook.com post link per line. Each post becomes an ad that keeps its likes, comments and shares; its text, media and link come from the post.</DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-3 px-5 pb-5"
          onSubmit={(e) => {
            e.preventDefault();
            if (good.length && !bad.length) {
              onAdd(good);
              setText("");
            }
          }}
        >
          <Textarea aria-label="Post IDs" rows={6} className="font-mono text-label" placeholder={"123456789012345\n104512345678901_987654321098765"} value={text} onChange={(e) => setText(e.target.value)} />
          <div aria-live="polite" className="grid gap-1 text-label">
            {good.length > 0 && <p className="text-slate-11">{good.length} {good.length === 1 ? "post" : "posts"} found.</p>}
            {bad.map((b) => (
              <p key={b.line} className="text-red-11">
                <span className="font-mono">{b.line.length > 48 ? `${b.line.slice(0, 48)}…` : b.line}</span>: {!b.result.ok && b.result.message}
              </p>
            ))}
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={good.length === 0 || bad.length > 0}>
              Add {good.length || ""} {good.length === 1 ? "post" : "posts"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function LibraryPicker({
  open,
  onOpenChange,
  library,
  brandId,
  brandName,
  chosen,
  onPick,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  library: CreativeItem[];
  /** The preset's brand: shown first; "All brands" shows the rest of the library too. */
  brandId: string;
  brandName?: string;
  chosen: Set<string>;
  onPick: (g: LibraryGroup[]) => void;
}) {
  const router = useRouter();
  const [selected, setSelected] = React.useState<Set<string>>(new Set());
  const [query, setQuery] = React.useState("");
  const [allBrands, setAllBrands] = React.useState(false);
  // Files uploaded since this page opened (another tab, the library) show up when the picker opens.
  React.useEffect(() => {
    if (open) router.refresh();
  }, [open, router]);
  const own = libraryGroups(library, brandId);
  const others = libraryGroups(library).filter((g) => g.lead.brandId !== brandId);
  const groups = allBrands ? [...own, ...others] : own;
  const shown = groups.filter((g) => !query || g.key.toLowerCase().includes(query.toLowerCase()) || Object.values(g.lead.tags).some((t) => t?.toLowerCase().includes(query.toLowerCase())));

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setSelected(new Set());
        onOpenChange(o);
      }}
    >
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>Pick creatives</DialogTitle>
          <DialogDescription>
            {allBrands ? "Every brand in the library." : `Creatives for ${brandName ?? "this preset's brand"}.`} Paired ratios come along together.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 px-5 py-4">
          <div className="flex items-center gap-2">
            <Input placeholder="Search by name, angle or hook" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search creatives" className="flex-1" />
            {others.length > 0 && (
              <label className="flex shrink-0 items-center gap-2 text-ui text-slate-11">
                <Checkbox checked={allBrands} onChange={(e) => setAllBrands(e.currentTarget.checked)} />
                All brands ({others.length} more)
              </label>
            )}
          </div>
          {!allBrands && others.length > 0 && own.length === 0 && (
            <p className="text-ui text-amber-11">No creatives are tagged {brandName ?? "with this brand"} yet, but {others.length} from other brands are. Tick &quot;All brands&quot; to use them.</p>
          )}
          {shown.length === 0 ? (
            <p className="py-10 text-center text-body text-slate-11">{groups.length ? "Nothing matches." : "The library has no creatives for this brand yet. Upload some first."}</p>
          ) : (
            <ul className="grid max-h-[420px] grid-cols-4 gap-3 overflow-y-auto p-0.5">
              {shown.map((g) => {
                const on = selected.has(g.id);
                const already = chosen.has(g.key);
                return (
                  <li key={g.id}>
                    <label className={cn("block overflow-hidden rounded-card border", on ? "border-iris-8 ring-1 ring-iris-8" : "border-slate-6 hover:border-slate-8", already && "opacity-60")}>
                      <div className="relative aspect-[4/5] bg-slate-3">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={g.lead.previewUrl} alt="" loading="lazy" className="size-full object-cover" />
                        <span className="absolute top-2 left-2 flex size-6 items-center justify-center rounded-control bg-slate-1/90 dark:bg-slate-2/90">
                          <Checkbox
                            checked={on || already}
                            disabled={already}
                            aria-label={`Select ${g.key}`}
                            onChange={() => setSelected((s) => (s.has(g.id) ? new Set([...s].filter((k) => k !== g.id)) : new Set(s).add(g.id)))}
                          />
                        </span>
                        <span className="absolute right-2 bottom-2 flex gap-1">
                          {g.ratios.map((r) => (
                            <Badge key={r} className="bg-black/60 text-white">
                              {r}
                            </Badge>
                          ))}
                        </span>
                      </div>
                      <p className="truncate px-2 py-1.5 text-ui font-medium">
                        {g.key}
                        {allBrands && g.lead.brandId !== brandId && <span className="block truncate text-label font-normal text-slate-11">{g.lead.brandName}</span>}
                      </p>
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button variant="primary" disabled={selected.size === 0} onClick={() => {
                onPick(groups.filter((g) => selected.has(g.id)));
                setSelected(new Set());
              }}>
              Add {selected.size || ""} {selected.size === 1 ? "creative" : "creatives"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
