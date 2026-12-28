# rank024_54d_this-isnt-hair-loss

Source: 720x1280, 24 fps, 759 frames (31.7 s), with audio.
Output: `kaven_batch/results/rank024_54d_this-isnt-hair-loss.mp4`

## Edited shots (wordmark "kaven" removed)

| Instance | Frames | Time | Shot | How |
|---|---|---|---|---|
| A | 597–758 | 0:24.88–0:31.58 | End shot: Kaven bottle on a pedestal among hair-like stalks ("4.8 stars from 14,726 reviews, 60-day guarantee …") | tracked all 162 frames |

Each edited frame was checked in before/after pairs and in a sweep of every edited frame. The shot is almost still, so
the fill was also checked for flicker: its frame-to-frame brightness change is lower than on the bare label beside it.
"DENSITY CREAM" and the rest of the label text (10-DAY HOLD, WATERPROOF, BARBER-GRADE FORMULA, 30ml) are untouched.

## Left on purpose

- Every burned-in caption ("This isn't hair loss …", "4.8 / stars / from / 14,726 / reviews, / 60-day / guarantee. …").
  None of them says Kaven.
- 0–571 (0:00.00–0:23.79): CG close-ups of scalp, hair strands, fibers and a flowing brown cream. No product is shown.
- 572–596 (0:23.83–0:24.83): before/after photo grid. No product is shown.

No Kaven logo appears anywhere else (no end card, graphic overlay, screenshot or clothing).

## Weak frames

None.

## check.py

Rendered with the updated `render.py` (`klib.apply_edit`, no letter outlines).

```
frames: source 759  output 759   audio track: source 31.63s  output 31.63s   (container duration: source 31.74s, output 31.64s - informational)
outside edits mean |dY|: median 0.67, worst 1.30 at frame 480  (re-encode noise is ~0.3-1.5)
letter-outline test inside edits: median 0.04, worst 0.19 at frame 664  (must be < 2.0)
edited runs (frames / time):
  597-758  (0:24.9 - 0:31.6)  162 frames
RESULT: OK
```
