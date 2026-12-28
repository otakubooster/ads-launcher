# S9 helper scripts

Used for rank037 and rank006. They import the kit (`kaven_batch/kit`) by relative path and do not modify it.

- `tm.py WD NAME REF FRAMES` — template-match the wordmark from a reference frame into other frames; prints keyframe JSON
  with NCC scores. Useful to show a bottle is static or to place keyframes where the tracker fails.
- `kfrevert.py WD [tol]` — run after rects.py: keyframes whose detector refinement jumped (captions or water merged into
  the detection) go back to the measured keyframe rect.
- `fillx.py WD [FRAMES]` — kit fill.py, plus protection for burned-in captions that sit on top of the logo
  (frames listed in config key `capfix`). Writes `WD/edits` in the kit format, so ba.py, sweep.py and check.py work unchanged.
- `render2.py WD OUT.mp4 [crf]` — kit render.py with the clipping fix: edited pixels take the cleaned value instead of
  `src + (clean − orig)`. The stock render.py leaves a faint letter-shaped fringe on bright logos (see the rank037 report).
