# rank037_10d_which-survives-one-shower — Kaven wordmark removal (session S9)

Source: `kaven_batch/videos/rank037_10d_which-survives-one-shower.mp4` (720×1280, 30 fps, 1649 frames, 54.9 s, audio).
Output: `kaven_batch/results/rank037_10d_which-survives-one-shower.mp4` (same frame count, audio copied unchanged).

## Edited shots

| Instance | Frames | Time | What |
|---|---|---|---|
| A | 944–1114 | 0:31.5 – 0:37.1 | Small black Kaven bottle at the foot of the shower rig, wordmark ≈58×18 px at (225, 899). Water drips over the bottle from ~988. |
| B | 1299–1402 | 0:43.3 – 0:46.7 | Same bottle, same place, after the shower ("THICKER YOUR HAIR"). |
| E | 1535–1648 | 0:51.2 – 0:54.9 | End-card bottle on the plinth, wordmark ≈93×29 px at (570, 804), with a light sweep across the cap. |

Kept on the bottles: "DENSITY CREAM", "10-DAY HOLD WATERPROOF…", "BARBER-GRADE FORMULA", "30ml / 1fl.oz", and every
caption word.

Every shot was checked with sweep.py over every edited frame, with ba.py pairs, and on the final sheet: no letter remnants,
patch edges or flicker were visible at 1×.

## How

- The video is AI-generated and the bottle does not move inside a shot. Template matching (`s9_tools/tm.py`) gave the same
  position to within a pixel in every frame. The tracker lost the wordmark wherever a caption touched it (965–984,
  1083–1111) and made bad detections at 987–989, 1082 and 1087. A and B therefore use a measured constant keyframe rect in
  those frames. After rects.py, `s9_tools/kfrevert.py` put back the keyframe rect wherever the detector refinement had
  merged caption or water pixels into the box (>2.5 px shift, or w ×1.12 / h ×1.4). The keyframes are listed in config.json.
- **Captions over the logo.** In shots A and B the burned-in caption words cover the lower part of the wordmark:
  - HOLDS 944–952, THROUGH 953–960, WHOLE 965–972, SHOWER 973–984, TOTAL 1082–1090, COVERAGE 1091–1111;
  - THICKER 1299–1300, HANDS 1337–1345.

  The kit's `protect()` can't be used here because it would also restore the white letters of the wordmark. I filled
  those frames with `s9_tools/fillx.py` instead. It is the kit fill.py with one addition: caption pixels (thick white glyphs
  plus their black outline) are kept out of the fill's source rows and copied back from the original afterwards.
  Frames are listed in config key `capfix`. The captions come out intact.
- E (end card) is plain kit fill, with no caption on the logo.
- Rendered with the kit's render.py, as updated on `kaven-logo-batch` (commit f696ee8: cleaned pixels written through
  `klib.apply_edit`, so no outline of the removed letters). check.py's new letter-outline test passes (worst 1.08, limit 2.0).

## Left on purpose

- **Burned-in caption "KAVEN"**, frames ≈864–878 (0:28.8 – 0:29.3), part of the karaoke caption "…FOUR KAVEN COATS…".
  It is a caption overlay, so the rules say to keep it.
- No other Kaven logo (graphic overlay, end-card logo, screenshot, clothing) appears in this video.

## Weak spots

- **Water stream over the logo, frames ≈988–1005 (0:32.9 – 0:33.5).** A thin diagonal water rivulet runs down the bottle
  across the wordmark. The column fill can't continue a diagonal streak, so inside the logo band (≈18 px tall) the stream
  turns into a short, soft vertical smear. Three other approaches (carrying a clean reference frame across the stream,
  screen-blending the water back, brightness-matched reference) were worse: letter ghosts, a dark patch, or a re-rendered
  "DENSITY CREAM". At 1× it reads as part of the moving water. It is still the least clean part of the video.
- Where captions overlap the logo, the top edge of the caption's black outline can be about 1 px rougher than the
  original. This is only visible zoomed in (3×).
- Water droplets that sat on the letters are rebuilt from the surrounding bottle surface, not reproduced.

## Renderer

The original kit render.py left a faint light or dark outline of the removed letters in this video (residual up to 20
levels on the bright wordmark), even though the cleaned crops were clean. The video was re-rendered with the fixed kit
render.py from `kaven-logo-batch`. Checked at 3–6× zoom on frames 956, 1000, 1060, 1100, 1340, 1590 and 1620: no letter
outline is left, and the captions crossing the logo are intact.

## check.py

```
frames: source 1649  output 1649   audio track: source 54.93s  output 54.93s   (container duration: source 55.04s, output 54.97s - informational)
outside edits mean |dY|: median 0.58, worst 1.60 at frame 1280  (re-encode noise is ~0.3-1.5)
letter-outline test inside edits: median 0.10, worst 1.08 at frame 956  (must be < 2.0)
edited runs (frames / time):
  944-1114  (0:31.5 - 0:37.1)  171 frames
  1299-1402  (0:43.3 - 0:46.7)  104 frames
  1535-1648  (0:51.2 - 0:54.9)  114 frames
RESULT: OK
```

## Reproduce

Config and rects: `results/work/rank037_10d_which-survives-one-shower/`. Helper scripts: `results/work/s9_tools/`. They
use the kit by relative path, and the kit itself is unmodified.

1. Run the README steps up to rects.py.
2. `python3 kaven_batch/results/work/s9_tools/kfrevert.py WD`
3. `python3 kaven_batch/results/work/s9_tools/fillx.py WD 944-1114,1299-1402,1535-1648`
4. `python3 kaven_batch/kit/render.py WD OUT.mp4` (the fixed version)
5. Run check.py.
