# rank012_22d_same-as-hair-fibers-black-men

Source: 720x1280, 30 fps, 1044 frames (34.9 s), with audio.
Output: `kaven_batch/results/rank012_22d_same-as-hair-fibers-black-men.mp4`

## Edited shots (wordmark "kaven" removed)

| Instance | Frames | Time | Shot | How |
|---|---|---|---|---|
| A | 0–68 | 0:00.00–0:02.27 | Barber brushing the scalp, gloved hand holding the bottle at the right | tracked 0–65; keyframes 66–68 (slide transition starts) |
| B | 71–86 | 0:02.37–0:02.87 | Slide transition: the bottle's word wraps out of the right edge | keyframed every frame, blur margins 82–86 |
| C | 69–84 | 0:02.30–0:02.80 | Same transition: the rest of the word comes back in at the left edge | keyframed every frame, blur margins 82–84 |
| D1k, D1a, D2 | 318–360 | 0:10.60–0:12.00 | Pump bottle held in the hand, the thumb covers the end of the word | three keyframe rects (k, a, and a sliver at the thumb edge rotated parallel to it, so no skin is sampled) |
| E | 426–467 | 0:14.20–0:15.57 | Bottle on the sink next to the phone timer and brush | tracked |
| F | 728–765 | 0:24.27–0:25.50 | Large bottle on the table ("YOU RUB IT / 10 DAYS") | tracked |
| G | 872–906 | 0:29.07–0:30.20 | Man pointing at the bottle in his gloved hand | tracked |
| H | 907–993 | 0:30.23–0:33.10 | Two bottles on the table, left bottle | tracked, pad [0, 5] for the k ascender |
| I | 907–993 | 0:30.23–0:33.10 | Two bottles on the table, right bottle (yellow FREE note) | tracked |
| J, J2 | 994–1043 | 0:33.13–0:34.77 | Gloved hand holding the bottle in the salon | keyframes measured from the letters in every frame; 1013–1032 (J2) kept off the glove finger beside the bottle edge |

Each edited frame was checked in before/after pairs and in a sweep of every edited frame.
"DENSITY CREAM" and the rest of the label text are untouched in every frame.

## Left on purpose

- Burned-in captions and overlays, including the caption **"TO KAVEN"** (about frames 884–910, 0:29.5–0:30.3), "TAP THE / LINK BELOW",
  "60% OFF", "60-DAY GUARANTEE", and the "Reply to Mike's comment" bubble (0–86). These are text overlays, not product prints.
- Other products: the "cheap powder" fiber bottle at 102–162 (0:03.40–0:05.40) and the white bottle thrown in the trash at
  813–871 (0:27.10–0:29.03). Neither shows the Kaven wordmark.
- 361–410 (0:12.03–0:13.67): the Kaven pump bottle over the head shows only the pump head and neck; no wordmark is visible.
- 316–317: white flash frames; no wordmark is visible even with contrast stretched.

No Kaven logo appears anywhere else (no end card, graphic overlay, screenshot or clothing).

## Weak frames

- D (318–360): at the thumb edge a 1–2 px light speck remains in a few frames (e.g. 344, 357), visible only at 4× zoom.
  It does not show at normal playback.

## check.py

Rendered with the updated `render.py` (`klib.apply_edit`, no letter outlines).

```
frames: source 1044  output 1044   audio track: source 34.8s  output 34.8s   (container duration: source 34.92s, output 34.81s - informational)
outside edits mean |dY|: median 0.54, worst 1.02 at frame 68  (re-encode noise is ~0.3-1.5)
letter-outline test inside edits: median 0.05, worst 0.34 at frame 1029  (must be < 2.0)
edited runs (frames / time):
  0-86  (0:00.0 - 0:02.9)  87 frames
  318-360  (0:10.6 - 0:12.0)  43 frames
  426-467  (0:14.2 - 0:15.6)  42 frames
  728-765  (0:24.3 - 0:25.5)  38 frames
  872-1043  (0:29.1 - 0:34.8)  172 frames
RESULT: OK
```
