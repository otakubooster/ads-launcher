"use client";

import * as React from "react";
import { Play } from "lucide-react";
import { loadAdMediaAction, loadAdPreviewAction } from "@/app/(app)/ads/actions";
import { Field, NativeSelect } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { AD_PREVIEW_FORMATS, type AdPreviewFormat } from "@fahd/shared/meta-options";
import type { AdMedia, AdMediaItem } from "@fahd/core";

const duration = (s: number | null) => (s === null ? null : `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`);
/** "Video 2", "Image 1": numbered within their kind, and plain "Video" when there's one. */
function labels(items: AdMediaItem[]) {
  const total = { video: items.filter((i) => i.kind === "video").length, image: items.filter((i) => i.kind === "image").length };
  const seen = { video: 0, image: 0 };
  return items.map((i) => {
    const n = ++seen[i.kind];
    const word = i.kind === "video" ? "Video" : "Image";
    return total[i.kind] > 1 ? `${word} ${n}` : word;
  });
}

/**
 * Ads Manager's ad preview beside the edit form: plays each of the live ad's videos
 * (size versions and Flexible options too), and shows Meta's own render per placement.
 */
export function AdPreview({ adId, className }: { adId: string; className?: string }) {
  const [media, setMedia] = React.useState<AdMedia | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [index, setIndex] = React.useState(0);
  const [tab, setTab] = React.useState("media");

  React.useEffect(() => {
    let live = true;
    void loadAdMediaAction(adId).then((res) => {
      if (!live) return;
      if (!res.ok || !res.data) return setError(res.ok ? "Couldn't read the ad's media." : `${res.error.title}. ${res.error.detail ?? ""}`);
      setMedia(res.data);
    });
    return () => {
      live = false;
    };
  }, [adId]);

  const items = media?.items ?? [];
  const videos = items.filter((i) => i.kind === "video").length;
  const at = Math.min(index, items.length - 1);
  const current = items[at];
  const names = labels(items);

  return (
    <section aria-label="Ad preview" className={cn("grid min-w-0 content-start gap-2", className)}>
      <h3 className="text-label font-medium text-slate-11">Ad preview</h3>
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="media">{videos ? (videos > 1 ? `Videos (${videos})` : "Video") : "Media"}</TabsTrigger>
          <TabsTrigger value="meta">Meta&apos;s preview</TabsTrigger>
        </TabsList>
        <TabsContent value="media" className="grid gap-2 pt-3">
          {error ? (
            <p role="alert" className="text-ui text-red-11">
              {error}
            </p>
          ) : !media ? (
            <Skeleton className="aspect-[9/16] max-h-[360px] w-full" aria-label="Loading the ad's media" />
          ) : !current ? (
            <p className="rounded-card border border-dashed border-slate-6 px-3 py-6 text-center text-ui text-slate-11">Meta returned no image or video for this ad. Try Meta&apos;s preview.</p>
          ) : (
            <>
              <Player item={current} label={names[at]!} onMetaPreview={() => setTab("meta")} />
              <p className="text-label text-slate-11 tabular-nums">
                {names[at]}
                {items.length > 1 && ` · ${at + 1} of ${items.length}`}
                {current.kind === "video" && current.seconds !== null && ` · ${duration(current.seconds)}`}
              </p>
              {items.length > 1 && (
                <ul aria-label="Media in this ad" className="flex flex-wrap gap-1.5">
                  {items.map((item, i) => {
                    const thumb = item.kind === "video" ? item.poster : item.url;
                    const name = names[i]!;
                    return (
                      <li key={item.kind === "video" ? item.id : item.url}>
                        <button
                          type="button"
                          aria-pressed={i === at}
                          aria-label={item.kind === "video" ? `Play ${name.toLowerCase()}` : `Show ${name.toLowerCase()}`}
                          onClick={() => setIndex(i)}
                          className={cn(
                            "relative block size-12 overflow-hidden rounded-control border bg-slate-3 outline-none focus-visible:ring-2 focus-visible:ring-iris-8",
                            i === at ? "border-iris-9 ring-1 ring-iris-9" : "border-slate-6 hover:border-slate-8",
                          )}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          {thumb && <img src={thumb} alt="" className="size-full object-cover" />}
                          {item.kind === "video" && (
                            <span className="absolute inset-0 flex items-center justify-center bg-black/30 text-white">
                              <Play className="size-4 fill-current" aria-hidden />
                            </span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </>
          )}
        </TabsContent>
        <TabsContent value="meta" className="pt-3">
          <MetaPreview adId={adId} />
        </TabsContent>
      </Tabs>
    </section>
  );
}

function Player({ item, label, onMetaPreview }: { item: AdMediaItem; label: string; onMetaPreview: () => void }) {
  const frame = "overflow-hidden rounded-card border border-slate-6 bg-black";
  if (item.kind === "image") {
    return (
      <div className={frame}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={item.url} alt={label} className="mx-auto block max-h-[360px] w-full object-contain" />
      </div>
    );
  }
  if (!item.source) {
    return (
      <div className={cn(frame, "relative")}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {item.poster ? <img src={item.poster} alt={`${label} poster`} className="mx-auto block max-h-[360px] w-full object-contain opacity-60" /> : <div className="aspect-[9/16] max-h-[360px]" />}
        <div className="absolute inset-x-0 bottom-0 grid gap-1.5 bg-black/75 p-3 text-ui text-white">
          <p>Meta doesn&apos;t give the app this video&apos;s file (it belongs to the Page&apos;s post).</p>
          <button type="button" onClick={onMetaPreview} className="justify-self-start rounded-control bg-white px-2.5 py-1 font-medium text-black outline-none focus-visible:ring-2 focus-visible:ring-iris-8">
            Watch in Meta&apos;s preview
          </button>
        </div>
      </div>
    );
  }
  return (
    <div className={frame}>
      {/* Keyed by video, so switching stops the last one. Meta gives no caption track to add. */}
      <video key={item.id} src={item.source} poster={item.poster ?? undefined} controls playsInline preload="metadata" aria-label={label} className="mx-auto block max-h-[360px] w-full" />
    </div>
  );
}

type Frame = { src: string; width: number; height: number };
const FRAME_WIDTH = 300;

/** Meta's render of the live ad in one placement: loaded from facebook.com only when asked. */
function MetaPreview({ adId }: { adId: string }) {
  const [format, setFormat] = React.useState<AdPreviewFormat>("MOBILE_FEED_STANDARD");
  const [frames, setFrames] = React.useState<Partial<Record<AdPreviewFormat, Frame | { error: string }>>>({});
  const frame = frames[format];

  React.useEffect(() => {
    if (frames[format]) return;
    let live = true;
    void loadAdPreviewAction(adId, format).then((res) => {
      if (!live) return;
      setFrames((f) => ({ ...f, [format]: res.ok && res.data ? res.data : { error: res.ok ? "Meta sent no preview." : `${res.error.title}. ${res.error.detail ?? ""}` } }));
    });
    return () => {
      live = false;
    };
  }, [adId, format, frames]);

  const name = AD_PREVIEW_FORMATS.find((f) => f.key === format)!.label;
  const scale = frame && "src" in frame ? Math.min(1, FRAME_WIDTH / frame.width) : 1;
  return (
    <div className="grid gap-3">
      <Field label="Placement" htmlFor="ad-preview-placement">
        <NativeSelect id="ad-preview-placement" value={format} onChange={(e) => setFormat(e.target.value as AdPreviewFormat)}>
          {AD_PREVIEW_FORMATS.map((f) => (
            <option key={f.key} value={f.key}>
              {f.label}
            </option>
          ))}
        </NativeSelect>
      </Field>
      {!frame ? (
        <Skeleton className="h-[360px] w-full" aria-label={`Loading Meta's ${name} preview`} />
      ) : "error" in frame ? (
        <p role="alert" className="text-ui text-red-11">
          {frame.error}
        </p>
      ) : (
        <div className="mx-auto overflow-hidden rounded-card border border-slate-6 bg-white" style={{ width: frame.width * scale, height: frame.height * scale }}>
          <iframe
            key={frame.src}
            src={frame.src}
            title={`Meta's ${name} preview`}
            width={frame.width}
            height={frame.height}
            loading="lazy"
            sandbox="allow-scripts allow-same-origin allow-popups allow-presentation"
            className="origin-top-left border-0"
            style={{ transform: scale < 1 ? `scale(${scale})` : undefined }}
          />
        </div>
      )}
      <p className="text-label text-slate-11">Meta&apos;s own render of the live ad, loaded from facebook.com. Changes you haven&apos;t published don&apos;t show here.</p>
    </div>
  );
}
