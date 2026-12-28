# rank006_50d_we-all-wish-this-existed — Kaven wordmark removal (session S9)

Source: `kaven_batch/videos/rank006_50d_we-all-wish-this-existed.mp4` (720×1280, 30 fps, 1064 frames, 35.5 s, audio).
Output: `kaven_batch/results/rank006_50d_we-all-wish-this-existed.mp4` (same frame count, audio copied unchanged).

## Edited shots

| Instance | Frames | Time | What |
|---|---|---|---|
| A | 179–219 | 0:06.0 – 0:07.3 | Bottle held up against a white wall ("IS THIS PRODUCT"). Wordmark ≈122×37 px. The bottle turns, so from ~205 the word wraps round the right edge of the bottle ("kave"). |
| B | 220–252 | 0:07.3 – 0:08.4 | Man in a barbershop holding the bottle out to the camera. Wordmark ≈73×22 px, tilted 6–15°. |
| C | 673–691 | 0:22.4 – 0:23.0 | Shirtless man holding the bottle next to his face. Wordmark ≈88×26 px, tilted ~15°. |
| D | 692–717 | 0:23.1 – 0:23.9 | Same scene after a jump cut. Ends in a fast move: 713–717 are heavily motion-blurred. |
| E | 718–744 | 0:23.9 – 0:24.8 | Same scene after a second jump cut. The bottle comes towards the camera: the wordmark grows from ≈104 to ≈175 px wide, tilted 27–33°. 718–719 are motion-blurred. |
| F | 781–802 | 0:26.0 – 0:26.7 | Gloved hand holding the bottle over a wood floor. Wordmark ≈100×30 px. The caption above it is untouched. |
| G, H | 803–871 | 0:26.8 – 0:29.0 | Two Kaven boxes standing in a shipping carton, one wordmark on each box (left G, right H). |

Edited runs, as check.py reports them: 179–252, 673–744, 781–871.

Kept on every product: "DENSITY CREAM", "10-Day Hold · Waterproof / Enriched With Castor Oil", "[Natural Formula]",
"30ml / 1fl.oz", and the box text ("10-DAY HOLD / WATERPROOF / ENRICHED WITH CASTOR OIL", "BARBER-GRADE FORMULA").
Every burned-in caption is kept.

How: the kit tracker held the wordmark in every frame of every instance (no keyframes needed). viz.py was checked for each
instance. Motion-blurred frames got wider margins (`blur`: D 713–717, E 718–719). Everything was filled with the stock kit
fill.py; no caption overlaps a logo here. Every instance was checked with sweep.py over every frame, ba.py pairs (sharpest,
most blurred, first and last frames) and the final sheet: no letter remnants, smudges, patch edges or flicker were visible.

Rendered with the kit's render.py, as updated on `kaven-logo-batch` (commit f696ee8: cleaned pixels written through
`klib.apply_edit`, so no outline of the removed letters). check.py's letter-outline test passes (worst 0.32, limit 2.0).
Zoomed checks of frames 190, 236, 740, 790 and 830 show no trace of the letters.

## Left on purpose / not edited

- **Burned-in caption "IT'S CALLED KAVEN"**, frames 220–253 (0:07.3 – 0:08.4). It is a caption overlay, so the rules say
  to keep it.
- 745–780 (0:24.8 – 0:26.0): the gloved barber holds the bottle upside down. Only the pump nozzle shows and the wordmark
  is hidden inside the hand, so there was nothing to remove.
- 872–982 (0:29.1 – 0:32.7): hard cut to the "EARLY BLACK FRIDAY" price card. It completely covers the blurred boxes
  behind it, so no wordmark is visible.
- Barbershop backgrounds (253–312, 983–1063): only other brands' products, blurred, with no Kaven product.
- Other brands' products, untouched: the spray can at 0–88, the hair-fibre spray at 401–432, the blue can at 464–504.
- No Kaven logo appears as a graphic overlay, end-card logo, screenshot or on clothing.

## Weak spots

None visible at normal playback. The frames to look at first, if anything, are the motion-blurred ones (713–719). There the
whole smeared wordmark area was rebuilt with wider margins. The smeared "DENSITY CREAM" below it is kept.

## check.py

```
frames: source 1064  output 1064   audio track: source 35.39s  output 35.39s   (container duration: source 35.5s, output 35.47s - informational)
outside edits mean |dY|: median 0.43, worst 0.95 at frame 750  (re-encode noise is ~0.3-1.5)
letter-outline test inside edits: median 0.05, worst 0.32 at frame 678  (must be < 2.0)
edited runs (frames / time):
  179-252  (0:06.0 - 0:08.4)  74 frames
  673-744  (0:22.4 - 0:24.8)  72 frames
  781-871  (0:26.0 - 0:29.0)  91 frames
RESULT: OK
```

## Reproduce

Config and rects: `results/work/rank006_50d_we-all-wish-this-existed/`.

1. Run the README steps: track.py, rects.py, `fill.py WD`.
2. `python3 kaven_batch/kit/render.py WD OUT.mp4` (the fixed version)
3. Run check.py.
