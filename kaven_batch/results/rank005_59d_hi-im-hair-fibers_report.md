# rank005_59d_hi-im-hair-fibers: report

Source: `kaven_batch/videos/rank005_59d_hi-im-hair-fibers.mp4`. It is 720x1280, 24 fps, 2644 frames (110.27 s), yuv420p, with audio.
Output: `kaven_batch/results/rank005_59d_hi-im-hair-fibers.mp4`.

The video shows the Kaven bottle in eight shots. In every one the "kaven" wordmark is white on the black bottle. It was
removed from all eight. Everything else stays: DENSITY CREAM, 10-DAY HOLD …, BARBER-GRADE FORMULA, 30ml / 1fl.oz, the
bottle character's face and limbs, every burned-in caption, the end-card offer text and the SHOP NOW button.

## Edited shots

Frames are 0-based. Times are frame / 24.

| Shot | Frames | Time | What it is | Notes |
|---|---|---|---|---|
| A | 992-1063 | 0:41.3 - 0:44.3 | The bottle character walks past the other products under a spotlight | pad [3,4]: the k's ascender sits on the bright highlight |
| B | 1064-1136 | 0:44.3 - 0:47.3 | Close-up of the bottle character | tracked on every frame |
| B2 | 1137-1146 | 0:47.4 - 0:47.8 | End of the same close-up: the character's own hand swings up past the "k" | see "Custom fixes" |
| C | 1770-1818 | 1:13.8 - 1:15.8 | Angry bottle with caution tape | captions "THAT'S WHY I" and "EXIST" sit lower and are untouched |
| D | 2000-2030 | 1:23.3 - 1:24.6 | Small bottle on the bathroom counter next to the timer | small wordmark, static |
| E | 2262-2314 | 1:34.2 - 1:36.4 | Bottle on the marble counter behind the man at the mirror | the caption sits right above the wordmark on 2262 and 2280-2293; see "Custom fixes" |
| F | 2383-2427 | 1:39.3 - 1:41.1 | Bottle character holding a 10:00 timer, tilted about 4° | |
| G | 2428-2508 | 1:41.2 - 1:44.5 | Man holding the bottle next to his face ("SO DON'T WAIT") | fingers untouched |
| H1, H2 | 2509-2643 | 1:44.5 - 1:50.1 | End card: two bottles, plus BUY 1 GET 1 FREE / 60-DAY MONEY-BACK GUARANTEE / SHOP NOW | both bottles cleaned (as the rank018 example does); overlay text kept; see "Custom fixes" |

check.py groups these into five runs: 992-1146, 1770-1818, 2000-2030, 2262-2314 and 2383-2643. That is 549 edited frames.

## Custom fixes beyond the kit defaults

I didn't change the kit. The video was rendered with the updated kit from kaven-logo-batch (`render.py` through
`klib.apply_edit`, the fix for faint letter outlines). These helper scripts are in
`results/work/rank005_59d_hi-im-hair-fibers/scripts/`, and config.json records each one (keys `pin`, `handfix`, `plate`,
`still_segments`). Order: `rects.py` → `pin.py` → `fill.py <ranges>` → `handfix2.py` / `plate.py` / `still.py`. Never run
`fill.py` without a range afterwards, or it overwrites these fixes.

- **pin.py (B2, 1137-1146).** As the hand moved in, the tracker latched onto the hand or onto DENSITY CREAM, and the detector's refinement of
  keyframes came out too wide or too short. These ten frames are their own keyframe-only instance B2 (excluded from B), with
  rects measured by hand. `pin.py` writes those rects into rects.json unchanged after every `rects.py`.
- **handfix2.py (B2, 1137-1143).** The motion-blurred hand passes right next to the "k". The kit's rectangular fill cut a
  straight edge through the hand. For these frames, everything left of the k's right edge (the k and the hand beside it)
  is rebuilt by inpainting the original. The kit fill is kept for the rest of the word. The two meet at a 6 px blend.
- **plate.py (E, 2262 and 2280-2293).** On these frames the white caption touches the top of the wordmark. The column
  fill pulled white from the caption down into the bottle. The bottle and counter are static, so these frames use a clean plate:
  the median of the cleaned caption-free frames 2264-2278 and 2294-2308. It is level-matched and given matching grain.
  Rows above y = 946 are left original, so the caption and its outline are untouched.
- **still.py (H1/H2, 2509-2643).** The end card is a still image in three still segments: 2509-2519, 2520-2639 and 2640-2643.
  The kit's new `"still": ["H1", "H2"]` option keeps the grain the same on every frame, and config.json uses it. But the tracked box
  still moves by fractions of a pixel, so the filled patch still changed by up to 0.07 levels on about 50 frames. `still.py`
  then reuses one cleaned patch per segment. The cleaned area changes only on the frames where the source itself changes
  (2520 and 2640).

## Logos deliberately left

None. No "kaven" logo appears anywhere except on the product: no graphic overlay, end-card logo, screenshot or clothing.
The burned-in captions never spell the brand. The other products in the lineup shots are other brands (hair fibers, a cap,
a spray, a minoxidil bottle, a clinic sign) and were not touched.

## Weak frames

- **1139-1141 (0:47.5):** the hand's blurred edge next to where the "k" was is rebuilt by inpainting. It reads
  naturally at 1x and 2.5x. Stepping frame by frame at high zoom, the hand's edge there is a little softer than in the original.
- Nothing else. Every other edited frame passed the ba.py and sweep.py checks with no remnant, patch edge or flicker.
  I also checked frames pulled from the rendered file (1024, 1139-1141, 1800, 2015, 2285, 2405, 2460, 2579).

## check.py output

```
frames: source 2644  output 2644   audio track: source 110.16s  output 110.16s   (container duration: source 110.27000000000001s, output 110.17s - informational)
outside edits mean |dY|: median 0.43, worst 0.97 at frame 2158  (re-encode noise is ~0.3-1.5)
letter-outline test inside edits: median 0.04, worst 0.38 at frame 2285  (must be < 2.0)
edited runs (frames / time):
  992-1146  (0:41.3 - 0:47.8)  155 frames
  1770-1818  (1:13.8 - 1:15.8)  49 frames
  2000-2030  (1:23.3 - 1:24.6)  31 frames
  2262-2314  (1:34.2 - 1:36.4)  53 frames
  2383-2643  (1:39.3 - 1:50.1)  261 frames
RESULT: OK
```

I looked at the check.py sheet: every sampled frame is clean, and the captions and end-card overlays are intact.
