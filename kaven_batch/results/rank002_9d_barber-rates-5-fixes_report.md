# rank002_9d_barber-rates-5-fixes: report

Source: `kaven_batch/videos/rank002_9d_barber-rates-5-fixes.mp4` (720x1280, 24 fps, 2323 frames, 96.9 s, audio)
Output: `kaven_batch/results/rank002_9d_barber-rates-5-fixes.mp4`

## Where Kaven appears

The video never shows a Kaven product in the footage. The only place the wordmark appears is a **composited
product packshot** (the DENSITY CREAM box and bottle). From 1:05.4 to the end it sits in the lower left of the frame,
next to the "4.6/5" rating. Both the box and the bottle carry the printed "kaven" wordmark. The packshot does not move
within each of its three placements, and it changes one frame after the footage cuts at 1698 and 1971.

The earlier product shots (HAIR COLOR SPRAY, HAIR FIBERS, MINOXIDIL 5%, the hair-transplant photo) are unbranded
generics. I checked the first, middle and last frame of every shot, and none shows a Kaven product.

**Judgement call, please confirm.** I treated the packshot's wordmarks as "the wordmark printed on Kaven products
(bottles, boxes, packaging)" and removed them, as on the end-card bottle in the rank018 example (instance "E"). I read
the README's "graphic overlay" exception as a standalone logo graphic, which this video does not have. If you would
rather keep the packshot as it is, the unchanged source file is the right deliverable for this ad.

## Edited shots

| Instance | What | Frames | Time |
|---|---|---|---|
| B1, K1 | box wordmark, bottle wordmark (packshot placement 1) | 1570-1698 | 1:05.4 - 1:10.8 |
| B2, K2 | box wordmark, bottle wordmark (placement 2, 1.44x larger) | 1699-1971 | 1:10.8 - 1:22.1 |
| B3, K3 | box wordmark, bottle wordmark (placement 3, same as 1) | 1972-2322 | 1:22.2 - 1:36.8 |

Only the "kaven" letters and their margins changed. "DENSITY CREAM" and all the other box and bottle text, the gold rule,
the bottle's highlights, the "4.6/5" rating and the man in the footage are untouched.

## Deliberately kept

- The burned-in caption **"Kaven"** (about frames 1570-1583, 1:05.4 - 1:06.0, centred at y ~ 760), and every other
  caption.
- "DENSITY CREAM" and all other product text on the packshot.
- Other logo appearances (end card, screenshot, clothing, standalone graphic): **none** in this video.

## Method (differs from the standard kit in three ways)

1. **Constant rects.** The packshot is static, but the tracker jittered by about +-2 degrees. Each instance uses
   constant keyframes at its first and last frame (in `config.json`), refined by `rects.py`. `track.json` was not used.
2. **One cleaned reference per keyframe interval** (`results/work/rank002_9d_barber-rates-5-fixes/freeze.py`).
   fill.py adds fresh grain to every frame, which shimmered (0.4-0.7 levels per frame) against a graphic whose pixels
   are frozen (0.02). freeze.py gives every frame of a GOP the same cleaned pixels:
   `cleaned_i = cleaned_ref + (1 - A)(original_i - original_ref)`, where A is fill.py's own feathered mask. This also
   removes a letter ghost on the frames where the encoder is still settling a newly appeared overlay (1570, 1699).
3. **Exact YUV render** (`render_exact.py`, next to freeze.py, used instead of `render.py`). render.py rebuilds the
   change from 8-bit BGR crops. Here the white letters (luma up to 255) sit on a near-black bottle, so the BGR values
   clip and the luma change needed (about -230) is beyond what render.py can express. The result was faint letter
   outlines of up to about 20 levels. freeze.py also stores the exact change of the Y/U/V planes per frame, and
   render_exact.py adds those directly to the source planes. Same pipeline otherwise: same x264 settings and colour
   tags, audio copied unchanged, every unedited pixel decoded straight from the source.

Reproduce with `WD=kaven_batch/work/rank002_9d_barber-rates-5-fixes`. Put the config.json and rects.json from
`results/work/rank002_9d_barber-rates-5-fixes/` in WD. Do not run `track.py`: there must be no `WD/track.json`. The
rects in rects.json are final. To rebuild them instead, run `rects.py $WD` after the dump.

```
python3 kaven_batch/kit/dump.py $WD 1570 2322
python3 kaven_batch/kit/fill.py $WD 1575 1685 1750 1800 1940 2000 2100 2200 2300
python3 kaven_batch/results/work/rank002_9d_barber-rates-5-fixes/freeze.py $WD 1570-1679:1575 1680-1698:1685 1699-1799:1750 1800-1919:1800 1920-1971:1940 1972-2039:2000 2040-2159:2100 2160-2279:2200 2280-2322:2300
python3 kaven_batch/results/work/rank002_9d_barber-rates-5-fixes/render_exact.py $WD kaven_batch/results/rank002_9d_barber-rates-5-fixes.mp4
python3 kaven_batch/kit/check.py $WD kaven_batch/results/rank002_9d_barber-rates-5-fixes.mp4 $WD/sheets/final.jpg
```

## Checks

- `ba.py` before/after pairs at 1570, 1575, 1680, 1699, 1800, 1971, 1972, 2160 and 2322, plus a `sweep.py` of every
  edited frame of all six instances: clean, with the bottle highlights running straight through.
- Close-ups taken from the **rendered mp4** (source | output | output at x4 contrast) at 1570, 1574, 1620, 1680, 1698,
  1699, 1702, 1800, 1946, 1971, 1972, 1976, 2040, 2161, 2281 and 2322: no letter remnant or patch edge, even at x4
  contrast.
- Numbers over all 753 edited frames of the rendered file, inside each wordmark box:
  - Letter pixels minus background pixels: within +-2.3 levels (source: +165 to +182). Shifting the mask by 3-6 px
    gives the same value, so what remains is the bottle's own shading, not letter-shaped.
  - Mean frame-to-frame change: 0.005-0.009 levels (source: 0.02-0.05). The largest single step is 0.4-0.95 levels at
    keyframe frames (1680, 1800, 2040), where the source itself jumps 3.5-4.2.
- `check.py`:

```
frames: source 2323  output 2323   audio track: source 96.81s  output 96.81s   (container duration: source 96.92s, output 96.81s - informational)
outside edits mean |dY|: median 0.51, worst 0.74 at frame 726  (re-encode noise is ~0.3-1.5)
edited runs (frames / time):
  1570-2322  (1:05.4 - 1:36.8)  753 frames
RESULT: OK
```

## Weak frames

None found.
