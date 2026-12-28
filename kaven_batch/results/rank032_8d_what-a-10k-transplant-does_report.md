# rank032_8d_what-a-10k-transplant-does: wordmark removal report

Source: `kaven_batch/videos/rank032_8d_what-a-10k-transplant-does.mp4`, 720x1280, 30 fps, 1739 frames, 0:58, with audio.
Result: `kaven_batch/results/rank032_8d_what-a-10k-transplant-does.mp4` (583 edited frames).

## Edited shots

The "kaven" wordmark appears only on the Density Cream bottle the doctor holds, in four shots. It was removed in every
frame of each shot.

| Shot | Frames | Time | What happens |
|---|---|---|---|
| A | 395-570 (176) | 0:13.2 - 0:19.0 | Doctor lifts the bottle into frame; fast whips at 395-436, 464-483, 528-529 |
| B | 770-835 (66) | 0:25.7 - 0:27.8 | Bottle swung towards the camera; from 787 to 817 the wordmark wraps the bottle's left edge against the white coat |
| C | 1121-1310 (190) | 0:37.4 - 0:43.7 | Bottle held at chest height; whips at 1121-1134, 1225-1240, 1263-1273 |
| D | 1588-1738 (151) | 0:52.9 - 0:57.9 (end of video) | Same framing; whips at 1588-1601, 1623-1628, 1644-1653 |

Shots checked with no Kaven product: 0-394 (drill animation, mirror selfie, procedure, face), 571-769 (doctor talking,
no bottle), 836-921 (barber shop; the white spray bottle on the shelf is not a Kaven product), 922-1120, 1311-1587
(doctor without the bottle, hair swatches).

## Deliberately left

- Burned-in captions are untouched, including the ones that say Kaven ("the Kaven density cream", e.g. frames
  802 and 835). Every edit sits between y 626 and 838, and the caption boxes start at about y 870, so no edit
  touches a caption.
- "DENSITY CREAM" and the other printed text on the bottle are kept.
- The logo does not appear anywhere else: no graphic overlay, end card, screenshot or clothing logo.

## How it was done (config notes)

- The kit tracker lost the bottle in every fast move. Every frame of every shot is therefore a keyframe, taken from
  a template-matching tracker run against hand-measured reference rects (config key `anchors`, which the kit
  ignores) and checked frame by frame. Frames the tracker got wrong were measured with grid.py (A 395-403,
  419-427, 433-435; B 770-820; D 1626, 1651).
- `blur` (wider margins) covers frames tracked with a motion blur of 9 px or more: A 33 frames, C 38, D 31.
- `norefine`: on motion-blurred frames the detector's deskew gives wrong angles (up to 14 degrees) or boxes almost
  twice too tall. That pulled finger and coat pixels into the fill, or erased the blurred DENSITY CREAM line. Those
  keyframes are kept exactly as given: A 21 frames, B 18, C 7, D 18. `rects.json` was built by running rects.py
  with the PNGs of those frames moved aside, since rects.py only refines keyframes whose frame is dumped.
  `rects.json` is the authoritative input to fill.py.
- Instances `Bk` (799-816) and `Ck` (1133-1134, 1263-1266): in these frames the first letter almost touches the
  bottle's left edge, with the white coat behind it. Any fill region that crossed that edge left a grey block on
  the coat. The main box is trimmed so its region stays at least 1.5 px inside the edge, and a narrow second box
  aligned with the edge covers the rest of the first letter, starting exactly at the edge. `exclude` Ck
  1135-1262 stops rects.py from interpolating between Ck's two groups.

## Weak frames

None shows letter remnants. Known compromises:

- On whip frames with heavy vertical blur, the smeared wordmark overlaps the smeared DENSITY CREAM line beneath it.
  Part of that blurred line goes with it and shows as a shorter dash: A (around 397-401, 419-427, 433-435); C 1264-1267;
  D 1589-1600, 1644-1653. This affects product text, not the logo, and isn't noticeable at playback speed.
- C 1243-1262, 1272, 1278: the thin highlight on the bottle's left edge is slightly softer for about 1 px inside the
  patch. It is visible only in 4x zooms.

## check.py

Rendered with the updated `render.py` (`klib.apply_edit`, no letter outlines) from the `kaven-logo-batch` kit fix.

```
frames: source 1739  output 1739   audio track: source 57.98s  output 57.98s   (container duration: source 58.09s, output 57.98s - informational)
outside edits mean |dY|: median 0.48, worst 1.14 at frame 122  (re-encode noise is ~0.3-1.5)
letter-outline test inside edits: median 0.18, worst 1.78 at frame 1703  (must be < 2.0)
edited runs (frames / time):
  395-570  (0:13.2 - 0:19.0)  176 frames
  770-835  (0:25.7 - 0:27.8)  66 frames
  1121-1310  (0:37.4 - 0:43.7)  190 frames
  1588-1738  (0:52.9 - 0:57.9)  151 frames
RESULT: OK
```

Only 4 of the 583 edited frames score above 1.0 (1703, 559, 561, 453). Amplified 8x, the difference between the output and the cleaned frame in those boxes is only compression grain, with no letter shapes.

The final sheet (first, middle and last frame of each run, taken from the output file at 1x) shows clean bottles and
intact captions.
