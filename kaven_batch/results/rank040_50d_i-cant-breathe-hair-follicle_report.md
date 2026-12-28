# rank040_50d_i-cant-breathe-hair-follicle: logo removal report

Source: `kaven_batch/videos/rank040_50d_i-cant-breathe-hair-follicle.mp4`: 720x1280, 24 fps, 1321 frames, 55.15 s, with audio.
Output: `kaven_batch/results/rank040_50d_i-cant-breathe-hair-follicle.mp4`

## Edited shots (the "kaven" wordmark removed from the bottle)

Frames are 0-based. Times are start of first frame to end of last frame.

| Instance | Frames | Time | Shot | Notes |
|---|---|---|---|---|
| A | 628-816 (189) | 0:26.17 - 0:34.04 | Bottle standing on the skin cross-section, slow push-in | Tracked on every frame, no keyframes needed |
| V1 | 1195-1222 (28) | 0:49.79 - 0:50.96 | Bottle on the vanity next to the hair character, medium | Tracked on every frame |
| V2 | 1223-1235 (13) | 0:50.96 - 0:51.50 | Same scene, closer cut | Tracked on every frame |
| V3 | 1236-1258 (23) | 0:51.50 - 0:52.46 | Same scene, back to medium | Tracked on every frame |
| EL, ER | 1259-1320 (62 each) | 0:52.46 - 0:55.04 | End card "EARLY BLACK FRIDAY / BUY 1 GET 1 FREE": left and right bottle, slow zoom | Both tracked on every frame |

In total 315 frames were edited. "DENSITY CREAM", the small print, the gold rule and "30ml / 1fl.oz" are untouched on every bottle.
I checked every edited frame with `sweep.py`, and the sharpest, first and last frames of every shot with `ba.py` at 2x zoom.
There are no letter remnants, patch edges or flicker. The bottle's highlights and the cap bands run straight through the cleaned area.

## Logo deliberately left (for you to decide)

- **Review cards, frames 1070-1194 (0:44.58 - 0:49.79):** the before/after review cards show "kaven" in large type under the stars, as the reviewer's brand line (Tyler, Raj, Ryan, David, Jake, Marcus, Andre, Chris). This is a graphic overlay, not product packaging, so it was left as is.
- Burned-in captions kept as is, as the rules require: "Kaven's tinted cream grips" (around frames 655-700, 0:27-0:29), "get Kaven" (around frames 1233-1258, 0:51.4-0:52.4), and "trykaven.com" on the end card (1259-1320).

## Weak frames

None. The shots are static or slow push-ins with no motion blur, and the wordmark is fully visible and sharp in all of them.

## Search for product shots

I read all five overview sheets (2 thumbs/s). A cut detector lists 27 shots, the shortest 13 frames long, so every shot contains at least one overview thumb. I looked at the first, middle and last frame of every shot.
The Kaven bottle appears only in the shots above. The cap, follicle, clipper and sink scenes (0-627, 817-1069) show no product.

## check.py output

Rendered with the updated `render.py` (writes through `klib.apply_edit`, no letter outlines); `check.py` includes the letter-outline test.

```
frames: source 1321  output 1321   audio track: source 55.04s  output 55.04s   (container duration: source 55.15s, output 55.04s - informational)
outside edits mean |dY|: median 0.67, worst 1.07 at frame 720  (re-encode noise is ~0.3-1.5)
letter-outline test inside edits: median 0.04, worst 0.30 at frame 1285  (must be < 2.0)
edited runs (frames / time):
  628-816  (0:26.2 - 0:34.0)  189 frames
  1195-1320  (0:49.8 - 0:55.0)  126 frames
RESULT: OK
```

Config and rects: `kaven_batch/results/work/rank040_50d_i-cant-breathe-hair-follicle/`.
