# rank014_39d_we-totally-lied-to-you

Source: 720x1280, 30 fps, 1010 frames (33.7 s), with audio.
Output: `kaven_batch/results/rank014_39d_we-totally-lied-to-you.mp4`

## Edited shots (wordmark "kaven" removed)

| Instance | Frames | Time | Shot | How |
|---|---|---|---|---|
| A | 47–100 | 0:01.57–0:03.33 | Shirtless man holding the bottle at the left ("YOU / TURNS OUT / OUR HAIR CREAM") | tracked; wider blur margins 84–92 (the bottle swings up, motion blur) |
| B | 614–627 | 0:20.47–0:20.90 | Tattooed man in a tank top holding the bottle in the barbershop | tracked |
| C | 628–646 | 0:20.93–0:21.53 | Gloved hand holding the bottle up to the camera | tracked |
| D | 647–662 | 0:21.57–0:22.07 | Bottle in hand by the white sink | tracked |
| E, E2 | 883–938 | 0:29.43–0:31.27 | Bottle in hand at the sink; it turns until only "kav" is left at its right edge | E tracked 883–902; E2 903–938 keyframes from the track, with the right end fitted to the bottle's silhouette in every frame so the last letter is gone right up to the edge and the wall behind is untouched |
| F | 939–954 | 0:31.30–0:31.80 | Same bottle, next cut | tracked |
| G | 955–1009 | 0:31.83–0:33.63 | Two Kaven boxes in a shipping carton in a warehouse: left box | tracked |
| H | 955–1009 | 0:31.83–0:33.63 | Same shot: right box | tracked |

Each edited frame was checked in before/after pairs and in a sweep of every edited frame (plus a 4× sweep of the
bottle edge for E/E2). "DENSITY CREAM" and the rest of the label and box text (10-DAY HOLD, WATERPROOF, 30ml, …)
are untouched in every frame.

## Left on purpose

- Every burned-in caption (one word at a time, e.g. "YOU", "WATERPROOF", "ONE", "GOOD DEAL ENDING SOON"). None of them
  says Kaven.
- 541–613 (0:18.03–0:20.43): black "WE SINCERELY APOLOGIZE" text graphic. It has no Kaven logo.
- 493–540 (0:16.43–0:18.00) and 663–684 (0:22.10–0:22.80): barber's gloved hand with an applicator or a metal tool.
  These are not Kaven products and show no wordmark.
- 730–752 (0:24.33–0:25.07): a black shaker held over the head (a hair-fiber type product). No wordmark is visible.

No Kaven logo appears anywhere else (no end card, graphic overlay, screenshot or clothing).

## Weak frames

None found. The light sliver of the last letter at the bottle's right edge (about 929–938) found in the first pass
was fixed with E2.

## check.py

Rendered with the updated `render.py` (`klib.apply_edit`, no letter outlines).

```
frames: source 1010  output 1010   audio track: source 33.6s  output 33.6s   (container duration: source 33.71s, output 33.67s - informational)
outside edits mean |dY|: median 0.41, worst 0.91 at frame 1009  (re-encode noise is ~0.3-1.5)
letter-outline test inside edits: median 0.05, worst 0.37 at frame 625  (must be < 2.0)
edited runs (frames / time):
  47-100  (0:01.6 - 0:03.3)  54 frames
  614-662  (0:20.5 - 0:22.1)  49 frames
  883-1009  (0:29.4 - 0:33.6)  127 frames
RESULT: OK
```
