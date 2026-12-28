# rank019_34d_pov-wipe-test: logo removal report

Source: `kaven_batch/videos/rank019_34d_pov-wipe-test.mp4` (720x1276, 30 fps, 436 frames, 14.7 s, with audio).
Output: `kaven_batch/results/rank019_34d_pov-wipe-test.mp4`.

The video has 7 shots (from an automatic cut list plus the overview sheets). Five of them are the back-of-the-head
demo, with a fiber spray, tissue wipes, gloved brushing and a paper test. Only two shots show the Kaven bottle.

## Edited shots ("kaven" removed from the bottle in every frame where it's visible)

| Inst. | Frames | Time | Shot | Notes |
|---|---|---|---|---|
| A | 205–237 | 0:06.8–0:07.9 | Selfie in a bathroom; the hand brings the bottle toward the camera | Wordmark tilted ~27°→37°, growing from ~85 to ~162 px wide; 205–209 are motion-blurred |
| B | 406–435 | 0:13.5–0:14.5 | The same footage reused as the final shot, under the "try for free / trykaven.com" overlay | The overlay sits below the bottle and never touches the wordmark |

63 frames are edited in total. The tracker held every frame, with no keyframes, blur margins or pads needed, and the
stock `fill.py` was used. Every frame was reviewed in a `sweep.py` sheet, with `ba.py` pairs on 205, 207, 209, 212, 216,
220, 225, 230, 237, 406, 408, 421, 431 and 435 (first, last, blurred and sharpest). No letter remnants, edges or flicker;
the label's soft vertical highlight runs straight through the cleaned area. "DENSITY CREAM", "10 Day Hold - Waterproof /
Enriched With Castor Oil", "(Natural Formula)" and "30ml / 1fl.oz" are intact.

## Left on purpose

- The **"trykaven.com"** and "try for free" overlay at 0:13.5–0:14.5: a burned-in text overlay, kept as the rules require.
- The **"POV: The anti baldness solution"** caption throughout.
- Frames 0–27 (0:00.0–0:00.9): a hair-fiber spray can with a blue "Hair…" label. This is another brand's product, not
  Kaven, so it was left untouched.
- No other Kaven logo (end card, screenshot, clothing) appears in this video.

## Weak spots

None found. The blurred frames 205–209 and 406–410 are as clean as the sharp ones.

## check.py output

Re-rendered with the updated `render.py` from kaven-logo-batch (commit f696ee8, writes through `klib.apply_edit`,
so no faint outline of the removed letters). The cleaned crops are unchanged. Output of the updated `check.py`:

```
frames: source 436  output 436   audio track: source 14.58s  output 14.58s   (container duration: source 14.7s, output 14.58s - informational)
outside edits mean |dY|: median 0.40, worst 0.59 at frame 420  (re-encode noise is ~0.3-1.5)
letter-outline test inside edits: median 0.05, worst 0.20 at frame 410  (must be < 2.0)
edited runs (frames / time):
  205-237  (0:06.8 - 0:07.9)  33 frames
  406-435  (0:13.5 - 0:14.5)  30 frames
RESULT: OK
```

A contrast-boosted (x6) zoom of the rendered edit areas shows no letter outline. The final sheet (frames decoded from the rendered file at normal size) shows a clean label in both shots.
