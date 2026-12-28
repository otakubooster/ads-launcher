# Kaven logo removal batch

Kaven (the brand that owns these ads) wants the **"kaven" wordmark printed on its products** removed from each video ad,
frame by frame, with the rest of every frame left untouched. The scripts in `kit/` do the heavy lifting; your job is to
find every appearance, set up the tracking, fix the hard frames, and check every edited frame before rendering.

## What to remove and what to keep

**Remove** the "kaven" wordmark on Kaven products (bottles, tubes, jars, boxes, packaging) in **every** frame where any
part of it is visible: sharp, blurred, tilted, small, partly cut off by the frame edge or the bottle edge, or partly
covered by fingers.

**Keep exactly as they are:**
- the other product text ("DENSITY CREAM", the small print, "30ml", the outline badge);
- burned-in captions and text overlays, **even when they say Kaven or trykaven.com**;
- comment-reply bubbles, stickers, other on-screen graphics;
- other brands' products (hair fibers, sprays, minoxidil, combs, tubes) and everything about the people.

If the Kaven logo appears anywhere else (a graphic overlay, an end-card logo, a website or phone screenshot, clothing),
do **not** remove it: list it in your report with its frame range so the user can decide.
If a video never shows the wordmark, copy the source file unchanged into `kaven_batch/results/` and say so in the report.

## Setup

```bash
pip install -r kaven_batch/kit/requirements.txt      # opencv-python-headless, numpy, imageio-ffmpeg (bundles ffmpeg)
```
Every script takes a work dir `WD` (use `kaven_batch/work/<video name without .mp4>`). To look at any sheet the scripts
write (`.jpg` / `.png`), open it with your file-reading tool: it is shown to you as an image. **Look at every sheet you
make.** Coordinates are always full-resolution frame pixels; frame indices are 0-based and exact.

## Workflow for one video

1. `python3 kaven_batch/kit/probe.py WD kaven_batch/videos/<file>.mp4` writes `WD/config.json`.
2. `python3 kaven_batch/kit/overview.py WD` writes contact sheets (2 thumbs per second) to `WD/sheets/ov_XX.jpg`.
   Read all of them and list every shot where a Kaven product is on screen (note its frame range).
   Fast cuts can hide a 3-6 frame product flash between thumbs: re-run with a smaller step (`overview.py WD 3`) around
   cuts or anywhere you are unsure.
3. For each candidate shot:
   - `dump.py WD a b` saves its frames (a-3..b+3) as PNGs.
   - `sheet.py WD out.jpg a b 1 0.3` shows every frame: find the exact first and last frame where the wordmark is visible.
   - `grid.py WD out.jpg 3 x,y,w,h f1 f2 ...` zooms with a coordinate grid. Measure the wordmark at a seed frame:
     `r = [cx, cy, w, h, ang]`: the rect tight around the letters (ascender of the k to the baseline), `ang` = baseline
     tilt in degrees, **positive when the text descends to the right**.
4. Add the instance to `WD/config.json` (edit the JSON):
   `"instances": {"A": {"a": first, "b": last, "seed": seed_frame, "r": [cx, cy, w, h, ang]}}`.
   One instance per bottle per shot (two bottles = A and B; the same bottle in another shot = a new instance).
   Light letters on a dark bottle are the default; for dark letters on a light label add `"polarity": "dark"`.
5. `track.py WD [A,B]` prints one char per frame (`.` tracked, `x` missed). Then **always** look at
   `viz.py WD out.jpg A` (boxes on every frame): each box must sit tightly on the letters.
   Where it misses or drifts (motion blur, whip pans, the bottle turning, fingers), add keyframes measured with grid.py:
   `"keyframes": {"A": {"frame": [cx, cy, w, h, ang], ...}}`: keyframes override the tracker, and frames between known
   rects are interpolated, so a keyframe every 2-4 frames through a hard stretch is enough. `"exclude": {"A": [frames]}`
   drops frames where the wordmark is completely hidden.
6. `rects.py WD`, then `fill.py WD` (or `fill.py WD 120-150` for a range) writes the cleaned crops to `WD/edits/`.
7. Check, and fix until it is invisible:
   - `ba.py WD out.jpg f1,f2,... 1.5` shows before|after pairs zoomed in: do the sharpest, the most blurred, the first
     and last frame of each shot, and anything that looked tricky.
   - `sweep.py WD out.jpg A` shows the cleaned result for **every** frame of the instance: look for leftover letter
     fragments, light or dark smudges, visible edges, or flicker between neighbouring frames.
   - Fixes: rect too small or off → keyframes; motion-blurred frames → `"blur": {"A": [frames]}` (wider margins);
     a glow or shadow around the letters → `"pad": {"A": [extra_x, extra_y]}`; a burned-in white caption passing over
     the logo area → `"captions": [{"a": f0, "b": f1, "y0": row0, "y1": row1}]` (restores the caption pixels).
     Then re-run `rects.py` and `fill.py` for those frames. `unedit.py WD frames` drops edits.
   - When a shot is done you may delete its PNGs with `free.py WD a b` (the edits are kept; rendering doesn't need them).
8. `render.py WD kaven_batch/results/<same file name>.mp4` builds the final video: every frame is decoded straight from the
   source and only the edited rectangles change; audio is copied unchanged.
9. `check.py WD kaven_batch/results/<file>.mp4 WD/sheets/final.jpg` must print `RESULT: OK` (same frame count and audio,
   nothing changed outside the edits). Look at `final.jpg` (frames from the rendered file at normal size).
10. Write `kaven_batch/results/<name>_report.md`: each edited shot with frame and time ranges, any logo you deliberately
    left (and why), any weak frames, and the check.py output. Copy `WD/config.json` and `WD/rects.json` to
    `kaven_batch/results/work/<name>/`. Do not commit `WD/frames`, `WD/edits`, `WD/m`, `WD/fm` or sheets.

## Quality bar

At normal playback nobody should be able to tell a logo was there: no letter remnants, no smudge or patch edge, no
flicker. The bottle's vertical highlights should run straight through the cleaned area (the fill rebuilds each column
from the clean pixels just above and below the logo, which is right for cylinders). The hardest frames are usually
whip pans and motion blur; spend your time there. A few heavily blurred transition frames with a faint trace are
acceptable only if you have tried keyframes, blur margins and pads, and you must list them in the report.

`example/rank018_config.json` is a finished config (gloved close-up of the bottle, plus the end-card bottle) for reference.

## Update: renderer fix (re-render before pushing)

`render.py` now writes cleaned pixels through `klib.apply_edit`. The old version could leave a faint outline of the
removed letters (6-20 levels) wherever the letters or the bottle were clipped in RGB: white letters on a black bottle,
or sub-black shadows. `check.py` now runs a letter-outline test (must be < 2.0), and it is part of `RESULT`.
`fill.py` accepts `"still": ["A"]` (the same grain on every frame, for still graphics and end cards) and
`"grain": {"A": k}` (grain strength, default 0.7).
