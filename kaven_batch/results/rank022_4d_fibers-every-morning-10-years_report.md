# rank022_4d_fibers-every-morning-10-years: report

- Source: `kaven_batch/videos/rank022_4d_fibers-every-morning-10-years.mp4` (720x1280, 24 fps, 2058 frames, 85.9 s, with audio)
- Result: `kaven_batch/results/rank022_4d_fibers-every-morning-10-years.mp4`
- Work files: `kaven_batch/results/work/rank022_4d_fibers-every-morning-10-years/`. This folder holds `config.json` and `rects.json`, plus the helper scripts described below.

The "kaven" wordmark on the Kaven Density Cream bottle has been removed in every frame where any part of it is visible, 198 frames in total. Nothing else was edited: "DENSITY CREAM", the small print, the captions, the review card and the people are unchanged.

## Edited shots

| Shot | Frames | Time | What is on screen | How it was cleaned |
|---|---|---|---|---|
| Whip-in | 996-1000 | 0:41.5-0:41.7 | The bottle swings into the gloved hands. The wordmark is a smeared horizontal band. | bandfill |
| A | 1001-1018 | 0:41.7-0:42.4 | The bottle is held up to the camera, blurred at first, then sharp. | fill.py, template keyframes, nodet, pad y -1.9 |
| B | 1019-1036 | 0:42.5-0:43.2 | The same bottle after a jump cut. | fill.py, template keyframes, nodet, pad y -2.4 |
| Turn-away | 1037-1039 | 0:43.2-0:43.3 | The bottle turns away under the fingers. The wordmark is a smeared band. | bandfill |
| Entry spin | 1904-1905, 1907 | 1:19.3-1:19.5 | The bottle enters from the right while spinning. The wordmark is a smeared band. | bandfill |
| E | 1906, 1908-2057 | 1:19.4-1:25.7 (last frame) | End shot: the bottle held next to the face. Short inserts and jump cuts at about 1925-1929, 1982-1989 and 2032-2034. | fill.py, template keyframes, nodet for 1906-1911, pad y -1.9 |

check.py reports these as two edited runs: 996-1039 and 1904-2057.

These frames were checked and need no edit:
- **1040-1068 (0:43.3-0:44.5):** the bottle is upside down in the fist while the product is applied, and the label faces away. Zoomed frames show no wordmark.
- **995 and 1903:** only the cap, or a blurred bottle under the glove, is visible, with no label.

## Logos and brand mentions deliberately left

None of these is the wordmark printed on a product, so all were kept as the brief requires.

| What | Frames | Time | Note |
|---|---|---|---|
| "Connor B. · Verified review · trykaven.com" review card | 1635-1778 | 1:08.1-1:14.1 | A graphic overlay card. Its text names Kaven and trykaven.com in plain type, with no wordmark graphic. **Listed for you to decide.** |
| Caption "this is Kaven" | ~1020-1040 | 0:42.5-0:43.3 | Burned-in caption. |
| Caption "he wrote first drop of rain and you look ridiculous Kaven actually holds" | ~1779-1781 | 1:14.1 | Burned-in caption. |
| Caption "it's called Kaven" | ~1905-1929 | 1:19.4-1:20.4 | Burned-in caption. |
| Competitor hair-fiber bottle ("his usual fibers") | 546-592 | 0:22.8-0:24.7 | Another brand's product. |

## Weak frames

These are all motion-smear frames. I tried keyframes, blur margins and pads first. The bandfill results below are much better than what fill.py gave, but they are not perfect when zoomed in. At normal playback I could not see any of them.

- **1039:** the bottle is half hidden under the fingers. The smeared wordmark band is replaced by a smooth mid-grey patch about 13x6 px. It matches the finger-shadow tone above it but has no texture. At 4x zoom it reads as a faint lighter patch. This is the weakest frame, one frame long.
- **1038:** there is a 1 px step at the band's faint left end, under the finger.
- **997 and 1000:** in these whip frames the cleaned area is smoother than the streaky smear around it. This shows only when zoomed in.

## Method notes

- **Tracking.** The kit's tracker and detector merged "kaven" with the "DENSITY CREAM" line 3-4 px below it on this small bottle. The wordmark is about 33x12 px, and the merged box was about 20 px high, so its letter mask would have erased DENSITY CREAM. Every frame of A, B and E therefore has a keyframe from template matching on the label (`tmpl_track.py`: translation, angle and scale search; the results are in `config.json` as keyframes).
- **nodet.** `nodet.py` runs after `rects.py`. It reverts the detector refinement for A, B and E 1906-1911, so those frames use the keyframe rect without a letter mask.
- **Pads.** Negative vertical pads keep fill.py's margin off the top row of DENSITY CREAM.
- **bandfill.** `bandfill.py` handles the 11 smear frames listed in `config.json` under `"bandfill"`. Where the bottle spins or whips, the wordmark becomes a bright horizontal band. fill.py takes up to 5 rows above and below the logo and counts glove pixels as background. Here that left grey boxes, dark vertical bars, and boxes running onto the thumb.
  - bandfill uses the same rotated-patch, column-interpolation idea, but samples only the 1-2 dark gap rows directly above and below the band.
  - Glove-bright pixels are never used as a source.
  - It smooths along the smear and writes edits in the same format as fill.py.
  - These frames are excluded from rects.json, so fill.py never overwrites them.
- **To reproduce** (from the repo root, with `WD=kaven_batch/work/rank022_4d_fibers-every-morning-10-years` and the scripts from the results work folder):

  ```
  python3 kaven_batch/kit/rects.py $WD
  python3 nodet.py $WD A,B
  python3 nodet.py $WD E:1905-1911
  python3 kaven_batch/kit/fill.py $WD
  python3 bandfill.py $WD
  python3 kaven_batch/kit/render.py $WD kaven_batch/results/rank022_4d_fibers-every-morning-10-years.mp4
  ```

  rects.py iterates over a set, so the instance order in rects.json can change between runs; the content does not.
- **Checks run.**
  - ba.py before/after pairs of the sharpest, most blurred, first and last frame of every shot, and every smear frame (2.5x-4x).
  - sweep.py of every frame of A, B and E.
  - Fixed-crop sequence sheets across 994-1004, 1034-1042 and 1902-1913, to look for flicker where the bottle enters or leaves.
  - check.py's final sheet at normal size, and source-vs-output crops from the re-rendered file.

## check.py

Re-rendered with the updated `render.py` from `kaven_batch` (commit f696ee8). It writes edits through `klib.apply_edit`, so no outline of the removed letters remains. The cleaned frames themselves are unchanged. I checked crops taken from the encoded output, including the frame with the worst outline score (2037), and no outline shows.

```
frames: source 2058  output 2058   audio track: source 85.8s  output 85.8s   (container duration: source 85.91s, output 85.8s - informational)
outside edits mean |dY|: median 0.56, worst 0.81 at frame 840  (re-encode noise is ~0.3-1.5)
letter-outline test inside edits: median 0.17, worst 1.02 at frame 2037  (must be < 2.0)
edited runs (frames / time):
  996-1039  (0:41.5 - 0:43.3)  44 frames
  1904-2057  (1:19.3 - 1:25.7)  154 frames
RESULT: OK
```
