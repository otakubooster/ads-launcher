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
- **Rendered with `s9_tools/render2.py` instead of the kit's render.py**, because of a kit bug (see below).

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

## Kit bug found: render.py leaves a letter-shaped ghost

`kit/render.py` writes `Y_out = Y_src + (yn − yo)`, where `yo` is the original crop. `yo` was decoded to BGR, clipped to
0..255 and converted back. For luma outside 16..235 (the bright wordmark letters, their dark anti-aliased edges) that
round trip is not lossless: in this video `Y_src − yo` reached 20 (p99 13). The rendered file therefore kept a faint light
or dark outline of the letters even though the cleaned PNG crops were perfect. check.py doesn't see it because it only
compares pixels outside the edits.

`render2.py` makes one change. In pixels the edit changed, it writes the cleaned value directly (`Y_out = yn`, and the same
for chroma with an area-weighted mask). Unchanged pixels keep the exact source values, as before. Measured against the
cleaned crops, edited pixels are now within mean 0.5–1.5 and p99 1.7–8 (encode noise).
**Renders made with the stock render.py, in other sessions and probably the rank018 example too, are likely to show this
ghost on bright logos when viewed at 2×.**

## check.py

```
frames: source 1649  output 1649   audio track: source 54.93s  output 54.93s   (container duration: source 55.04s, output 54.97s - informational)
outside edits mean |dY|: median 0.58, worst 1.60 at frame 1280  (re-encode noise is ~0.3-1.5)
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
4. `python3 kaven_batch/results/work/s9_tools/render2.py WD OUT.mp4`
5. Run check.py.
