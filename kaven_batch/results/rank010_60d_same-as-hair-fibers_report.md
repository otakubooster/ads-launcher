# rank010_60d_same-as-hair-fibers: logo removal report

Source: `kaven_batch/videos/rank010_60d_same-as-hair-fibers.mp4`: 720x1280, 30 fps, 929 frames, 31.17 s, with audio.
Output: `kaven_batch/results/rank010_60d_same-as-hair-fibers.mp4`

## Edited shots (the "kaven" wordmark removed from the bottle)

Frames are 0-based. Times run from the start of the first frame to the end of the last frame.

| Instance | Frames | Time | Shot | Notes |
|---|---|---|---|---|
| A | 0-30 (31) | 0:00.00 - 0:01.03 | Opening: he holds the bottle up next to the comment-reply bubble | Tracked on every frame |
| T | 320-366 (47) | 0:10.67 - 0:12.23 | Hand holds the bottle over the tub ("it's gone", "But Kaven / is different"); the bottle turns, so around 340-356 only "kav" plus part of "e" shows at its right edge | Tracked on every frame; 320 (heavy motion blur) has a keyframe and wider blur margins |
| M | 783-802 (20) | 0:26.10 - 0:26.77 | Shirtless man holds the tilted bottle (24-37 degrees) next to his face ("to Kaven") | 783-786 (blurred, small) have keyframes and blur margins; 802 (whip blur) has blur margins |
| L | 839-928 (90) | 0:27.97 - 0:30.97 (end) | Closing shot, left bottle: held low and tilted (about -35 degrees), then whipped up to upright | 839-858 have a keyframe on every frame (heavy motion blur); 859-928 tracked |
| R | 839-868 (30) | 0:27.97 - 0:28.97 | Closing shot, right bottle: held low and tilted (25-50 degrees), then whipped up | 839-858 have a keyframe on every frame; 859-868 tracked; 866-868 have blur margins |
| R2 | 869-928 (60) | 0:28.97 - 0:30.97 (end) | Same right bottle, brought close; in 872-878 "kaven" runs into the right frame edge | 869-878 have keyframes and blur margins; 879-928 tracked |

In total 188 frames were edited. "DENSITY CREAM", "10-Day Hold - Waterproof / Enriched With Castor Oil", the "Natural Formula" badge and "30ml/1fl.oz" are kept on every bottle.
In the closing shot the bottles' text lines are packed tightly. I kept the boxes tight, with no extra blur margin, in 839-858 so the clean-up stays off the "DENSITY CREAM" line.
A caption band (839-866, rows 832-874) restores the "fibres" / "and click below" caption pixels next to the left bottle.

I checked every edited frame with `sweep.py`. I looked at `ba.py` before/after pairs of the first, sharpest, most blurred and last frames of each instance, and checked 839-853 crop by crop at 1.3-1.6x.

## Logo deliberately left (for you to decide)

- No Kaven wordmark on a product is left: it is removed from every frame where a Kaven bottle shows it.
- Burned-in captions and overlays are kept as is, as the rules require:
  - the comment-reply bubble "Reply to Marcus_188's comment / Isn't this cream just the same as hair fibers?" (0-30);
  - "it's gone", "But Kaven / is different" and "to Kaven";
  - "Ditch the old fibres", "and click below", "to grab" and "45% off today".
- I saw no off-product Kaven logo (graphic overlay, end card, screenshot or clothing) in this video.

## Other products left as they are (not Kaven packaging)

- 139-159 (0:04.63 - 0:05.33): a dark spray bottle with no readable text.
- 367-402 (0:12.23 - 0:13.43): a metallic "MIRA" bottle.
- 595-634 (0:19.83 - 0:21.17): a blue/black spray can.
- 810-838 (0:27.00 - 0:27.97): the old hair-fibre jar ("Ditch the old fibres") thrown into the bin: a wide jar with a screw lid and a light label band, motion-blurred, with no Kaven wordmark.

## Weak frames

- 849-853 (0:28.30 - 0:28.47), both closing bottles: the bottles are whipped upward and every text line is smeared vertically into the next.
  - The wordmark band is removed. The remaining smeared text block ("DENSITY CREAM" and below) now starts with a straighter top edge than the original smear.
  - At normal size and playback it reads as motion blur, and no letters remain; you may notice it when stepping frame by frame.
- 846-848, right bottle: the cap's highlight continues softly down through the cleaned area to "DENSITY CREAM". No letters remain.

## Search for product shots

- I read every overview sheet. A cut detector lists 41 shots, and I looked at the first, middle and last frame of each.
- The one-frame flashes at 590-594, 682 and 803 are transitions. 803 is a whip blur from the bottle shot into the bin shot, and nothing legible is on the smeared bottle.
- The Kaven bottle appears only in the four shots above.

## check.py output

Rendered with the updated `render.py` (writes through `klib.apply_edit`, no letter outlines); `check.py` includes the letter-outline test.

```
frames: source 929  output 929   audio track: source 31.06s  output 31.06s   (container duration: source 31.17s, output 31.06s - informational)
outside edits mean |dY|: median 0.43, worst 0.98 at frame 315  (re-encode noise is ~0.3-1.5)
letter-outline test inside edits: median 0.05, worst 0.35 at frame 351  (must be < 2.0)
edited runs (frames / time):
  0-30  (0:00.0 - 0:01.0)  31 frames
  320-366  (0:10.7 - 0:12.2)  47 frames
  783-802  (0:26.1 - 0:26.7)  20 frames
  839-928  (0:28.0 - 0:30.9)  90 frames
RESULT: OK
```

Config and rects: `kaven_batch/results/work/rank010_60d_same-as-hair-fibers/`.
