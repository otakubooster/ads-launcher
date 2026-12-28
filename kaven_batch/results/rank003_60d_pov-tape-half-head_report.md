# rank003_60d_pov-tape-half-head: logo removal report

Source: `kaven_batch/videos/rank003_60d_pov-tape-half-head.mp4`: 720x1276, 30 fps, 552 frames, 18.53 s, with audio.
Output: `kaven_batch/results/rank003_60d_pov-tape-half-head.mp4`

## Edited shots (the "kaven" wordmark removed from the bottle)

Frames are 0-based. Times are start of first frame to end of last frame.

| Instance | Frames | Time | Shot | Notes |
|---|---|---|---|---|
| F | 157-185 (29) | 0:05.23 - 0:06.20 | Gloved hand holds the bottle over the wood floor; it tilts slightly | Tracked on every frame |
| Z | 519-551 (33) | 0:17.30 - 0:18.40 (end) | Closing shot: he holds the bottle tilted about 30-37 degrees next to his face and brings it toward the camera | Tracked on every frame, including the motion-blurred first frames 519-523 |

In total 62 frames were edited. "DENSITY CREAM", "10-Day Hold - Waterproof / Enriched With Castor Oil", the "Natural Formula" badge and "30ml/1fl.oz" are untouched.
I checked every edited frame with `sweep.py`. I also looked at `ba.py` pairs of the first, sharpest and last frames, and the blurred frames 519-524 at 3x zoom.
There are no letter remnants or patch edges. The bottle's highlight band runs straight through the cleaned area, along the tilted bottle in shot Z.

## Logo deliberately left (for you to decide)

- None on Kaven products: the wordmark is removed from every frame where the bottle shows it.
- Burned-in captions kept as is, as the rules require: "Buy 1 Get 1 FREE" and "trykaven.com" (519-551) and "POV: The anti baldness solution" (0-518).

## Other products left as they are (not Kaven packaging)

- 31-58 (0:01.03 - 0:01.97): a small black hair-fiber jar he opens. No Kaven wordmark.
- 186-218 (0:06.20 - 0:07.30): a white plastic applicator bottle in the gloved hand. No text visible.
- 284-312 (0:09.47 - 0:10.43): a large black tube with orange stripes and a domed cap, dispensing white cream into the glove. It is not the Kaven pump bottle, and no wordmark is visible on it.

## Weak frames

None worth listing. Frames 519-523 are motion-blurred, and their wordmark is fully removed as well (checked at 3x).

## Search for product shots

I read both overview sheets (2 thumbs/s). A cut detector lists 18 shots, and I looked at the first, middle and last frame of every one.
The only shot shorter than the 15-frame overview step is 59-66 (8 frames): the tape on his head, no product. The Kaven bottle appears only in the two shots above.

## check.py output

Rendered with the updated `render.py` (writes through `klib.apply_edit`, no letter outlines); `check.py` includes the letter-outline test.

```
frames: source 552  output 552   audio track: source 18.41s  output 18.41s   (container duration: source 18.53s, output 18.41s - informational)
outside edits mean |dY|: median 0.41, worst 0.63 at frame 450  (re-encode noise is ~0.3-1.5)
letter-outline test inside edits: median 0.04, worst 0.27 at frame 185  (must be < 2.0)
edited runs (frames / time):
  157-185  (0:05.2 - 0:06.2)  29 frames
  519-551  (0:17.3 - 0:18.4)  33 frames
RESULT: OK
```

Config and rects: `kaven_batch/results/work/rank003_60d_pov-tape-half-head/`.
