# rank017_23d_hair-transplants-start-with-a-cut: logo removal report

Source: `kaven_batch/videos/rank017_23d_hair-transplants-start-with-a-cut.mp4` (720x1280, 30 fps, 2071 frames, 69.1 s, with audio).
Output: `kaven_batch/results/rank017_23d_hair-transplants-start-with-a-cut.mp4`.

The first 0:25.8 (anatomy animation, scalpels, the "GRAFTS" jar, coins) and 0:29.6–0:54.4 (hair close-ups, the "Day 1–30"
sequence) never show a Kaven product. I checked every shot with an automatic cut list (36 shots, first/middle/last frame
of each) on top of the 2-per-second overview sheets. The split-screen before/after clips (0:58.1–0:59.9) show no product.

## Edited shots ("kaven" removed from the bottle in every frame where it's visible)

| Inst. | Frames | Time | Shot | Notes |
|---|---|---|---|---|
| A | 776–835 | 0:25.9–0:27.8 | Bottle on a podium, lightning bolts around it | Bolts touch the area above the logo; cleaned with `kit/fill_glow.py` (see below) so they don't smear down into the patch |
| B | 836–860 | 0:27.9–0:28.7 | Bottle on a podium above a dish of cream | Letter "n" sits on the cyan rim reflection; the rim is preserved |
| C | 861–885 | 0:28.7–0:29.5 | Same set, closer (jump cut at 860/861) | |
| D | 1634–1708 | 0:54.5–0:56.9 | Bottle on a turntable, shade swatches circling in front | Swatches pass under the logo (over "DENSITY CREAM"); never over the wordmark. 1691–1693: the detector lost the k ascender, so those rects are interpolated from 1690 and 1694 |
| E | 1709–1741 | 0:57.0–0:58.0 | Barbershop, man holds the bottle up, it tilts up to ~15° | "4.8 ★ · 14,726 reviews" badge and caption untouched |
| F | 1798–1830 | 0:59.9–1:01.0 | Bathroom, man holds the bottle tilted ~19° | 1813 is motion-blurred; it's clean |
| G | 1831–1907 | 1:01.0–1:03.6 | Bottle on a podium under stage lights | "60-Day Money-Back Guarantee" badge untouched |
| H | 1908–1960 | 1:03.6–1:05.3 | Hand turns the bottle against a white wall; the logo slides off the bottle's right edge | Tracked down to the last visible "kav" sliver at 1960; the bottle edge stays sharp |
| I | 1961–2032 | 1:05.4–1:07.7 | Bottle on a podium under stage lights | "BUY 1 GET 1 FREE" badge untouched |
| J | 2033–2070 | 1:07.8–1:09.0 | Hand-held bottle against the white wall, to the last frame | |

491 frames are edited in total. Every frame of every instance was reviewed in a `sweep.py` sheet, with `ba.py` pairs on the
first, last, sharpest, blurred and tricky frames (lightning, swatches, bottle edge). No letter remnants, patch edges or
flicker were found. "DENSITY CREAM", "10-DAY HOLD", "30ml / 1fl.oz" and the other label text are intact.

## Left on purpose

- Burned-in caption word **"KAVEN"**, frames 794–800 (0:26.5–0:26.7), part of the word-by-word caption. Kept as the rules require.
- All other captions, the "60-Day Money-Back Guarantee" and "BUY 1 GET 1 FREE" badges, and the "4.8 ★ · 14,726 reviews"
  badge. None of them contains the Kaven logo.
- No other Kaven logo (end card, screenshot, clothing) appears in this video.

## Weak spots

- Lightning shot (A, mostly 790–814 and 827–835): where a bolt ends just above or on the wordmark, its tip is now cut
  off a few pixels higher, at the top of the cleaned area, so it ends a little bluntly. The light the bolt casts on the
  bottle continues smoothly. It isn't noticeable at normal playback in this busy, flickering shot.
- Nothing else is weak.

## Tooling note

Instance A needs `python3 kaven_batch/kit/fill_glow.py WD` instead of `fill.py`. I added it to the kit on this branch; the
stock kit files are unchanged. It is `fill.py` plus an opt-in config knob, `"glow": {"A": ["776-835"]}`. For the listed
frames, thin bright strokes such as lightning are left out of the clean rows the column fill samples. A column with no
clean sample then takes its value from its neighbours across x, instead of dragging the bolt down as a vertical streak.
Every other instance and frame is cleaned with exactly the same code as `fill.py`. `rects.json` holds the final rects,
including the interpolated D 1691–1693.

## check.py output

Re-rendered with the updated `render.py` from kaven-logo-batch (commit f696ee8, writes through `klib.apply_edit`,
so no faint outline of the removed letters). The cleaned crops are unchanged. Output of the updated `check.py`:

```
frames: source 2071  output 2071   audio track: source 69.03s  output 69.03s   (container duration: source 69.14s, output 69.03s - informational)
outside edits mean |dY|: median 0.51, worst 0.90 at frame 600  (re-encode noise is ~0.3-1.5)
letter-outline test inside edits: median 0.05, worst 0.30 at frame 1959  (must be < 2.0)
edited runs (frames / time):
  776-885  (0:25.9 - 0:29.5)  110 frames
  1634-1741  (0:54.5 - 0:58.0)  108 frames
  1798-2070  (0:59.9 - 1:09.0)  273 frames
RESULT: OK
```

A contrast-boosted (x6) zoom of the rendered edit areas shows no letter outline. The final sheet (frames decoded from the rendered file at normal size) shows clean labels in every shot.
