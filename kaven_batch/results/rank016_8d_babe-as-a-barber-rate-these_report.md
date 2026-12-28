# rank016_8d_babe-as-a-barber-rate-these — Kaven wordmark removal

Source: `kaven_batch/videos/rank016_8d_babe-as-a-barber-rate-these.mp4` (720x1280, 24 fps, 1941 frames, 81.0 s, audio).
Output: `kaven_batch/results/rank016_8d_babe-as-a-barber-rate-these.mp4`.

## How the video was searched
- All 7 overview sheets (2 thumbs/s) read, plus an automatic cut list (43 shots) with the first, middle and last
  frame of every shot, so short flashes between thumbs were covered.
- Shots with any product or lettering were dumped and inspected frame by frame (sheet.py / grid.py).

## Edited shots (wordmark removed)

| Instance | Shot | Frames | Time | Notes |
|---|---|---|---|---|
| A | Bottle held in hand over a white sink ("7 shades" / "so it's your real color" captions) | 1314-1345 (32 frames) | 0:54.8 - 0:56.0 | Wordmark ~140x43 px, tilt ~6°; tracked on every frame, no keyframes needed. The "n" touches the bottle edge in the last frames; the edge is intact after cleaning. |
| C | Bottle close-up in front of a man's face ("It's buy one, get one free" caption) | 1745-1782 (38 frames) | 1:12.7 - 1:14.2 | Wordmark ~210x65 px, tilt ~2°; tracked on every frame, no keyframes needed. |

Both shots start and end on hard cuts (1313 → 1314, 1345 → 1346, 1744 → 1745, 1782 → 1783), so no frame outside
these ranges shows the wordmark. "DENSITY CREAM", the small print, the "Natural Formula" badge and "30ml/1fl.oz"
are untouched; the bottle's vertical highlights run straight through the cleaned area.

Checks done: ba.py before/after pairs (first, middle, last and extra frames of each shot, at 1.2x-2x),
sweep.py of all 70 edited frames, and the final 1x sheet from the rendered file. No letter remnants, patch edges,
smudges or flicker found.

## Kaven product shown but wordmark not visible (left unchanged)
- 1552-1596 (1:04.7 - 1:06.5): gloved hand squeezing the bottle onto the head. The label is inside the fist the
  whole shot; only the cap/collar shows. The small white flecks between the fingers (around 1578-1596) are
  highlights on the glove creases, not letters (checked at 3x zoom).

## Kaven name/logo elsewhere (deliberately left, per the rules)
- Burned-in caption badge "5. KAVEN / 10/10" (frames 1200-1419, 0:50.0 - 0:59.1, including over
  bottle shot A) and the spoken-word caption "called Kaven" (around 0:51): text overlays, kept.
- No end card, screenshot or clothing with the Kaven logo in this video.

## Other lettering checked and not touched
- 1420-1447 (0:59.2 - 1:00.3): black cap on a hook with white condensed uppercase lettering ("…YAM"):
  not the Kaven wordmark (and clothing in any case).
- 514-538 spray can, 617-643 fibers tub, 945-979 blurred barbershop products, 1448-1466 clippers: other brands.

## Weak frames
None.

## check.py output
Re-rendered with the fixed `render.py` (klib.apply_edit, kit commit f696ee8); same edits as before. Contrast-boosted
crops of the logo area taken from the rendered file show no letter outline.
```
frames: source 1941  output 1941   audio track: source 80.89s  output 80.89s   (container duration: source 81.0s, output 80.9s - informational)
outside edits mean |dY|: median 0.44, worst 0.92 at frame 1680  (re-encode noise is ~0.3-1.5)
letter-outline test inside edits: median 0.05, worst 0.21 at frame 1749  (must be < 2.0)
edited runs (frames / time):
  1314-1345  (0:54.8 - 0:56.0)  32 frames
  1745-1782  (1:12.7 - 1:14.2)  38 frames
RESULT: OK
```

Config and rects: `kaven_batch/results/work/rank016_8d_babe-as-a-barber-rate-these/config.json`, `rects.json`.
