# rank004_60d_pov-comb-shock: wordmark removal report

Source: `kaven_batch/videos/rank004_60d_pov-comb-shock.mp4`, 720x1276, 30 fps, 514 frames, 0:17, with audio.
Result: `kaven_batch/results/rank004_60d_pov-comb-shock.mp4` (53 edited frames).

## Edited shots

| Shot | Frames | Time | What happens |
|---|---|---|---|
| A | 206-227 (22) | 0:06.9 - 0:07.6 | Close-up of the Density Cream bottle held over a bathtub |
| B | 483-513 (31) | 0:16.1 - 0:17.1 (end of video) | Man holds the bottle up to the camera, tilted about 40 degrees, with the "try for free / trykaven.com" caption |

The "kaven" wordmark was removed in every frame of both shots. The kit tracker held both shots on every frame,
so no keyframes were needed. `pad` B [2, 2] widens shot B's region by 2 px, which covers the tip of the "k"
ascender that otherwise left a 2-3 px fleck on frame 500.

## Deliberately left

- The burned-in caption "try for free / trykaven.com" (483-513) and "POV: The anti baldness solution" (0-482) are
  untouched. Every edit sits between y 472 and 694; the caption starts at about y 840.
- "DENSITY CREAM" and the other printed text on the bottle are kept.
- Other brands' products are kept: the MIRAJ Anti-DHT shampoo and the white MIRAJ bottle (479-482).
- Other products checked and found not to be Kaven, or showing no Kaven wordmark: the small black mouth spray
  (51-65); the spray can (84-123); the white box/tube (228-247); a black bottle with large uppercase white text that
  drops through the top of frame at 312-313, motion-blurred across 2 frames, with a label layout unlike the Kaven
  bottle; and the dark grey squeeze bottle (320-341), which carries only small text and no wordmark.
- The logo does not appear anywhere else: no graphic overlay, end card, screenshot or clothing logo.

## Weak frames

None. Shot A is sharp and steady. Shot B is slightly motion-blurred in 483-486; the full wordmark sits inside the
region there and is cleanly removed.

## check.py

Rendered with the updated `render.py` (`klib.apply_edit`, no letter outlines) from the `kaven-logo-batch` kit fix.

```
frames: source 514  output 514   audio track: source 17.13s  output 17.13s   (container duration: source 17.25s, output 17.13s - informational)
outside edits mean |dY|: median 0.37, worst 0.60 at frame 502  (re-encode noise is ~0.3-1.5)
letter-outline test inside edits: median 0.04, worst 0.24 at frame 223  (must be < 2.0)
edited runs (frames / time):
  206-227  (0:06.9 - 0:07.6)  22 frames
  483-513  (0:16.1 - 0:17.1)  31 frames
RESULT: OK
```

The final sheet (first, middle and last frame of each run, taken from the output file) shows clean bottles and an
intact caption.
