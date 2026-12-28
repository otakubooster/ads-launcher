# rank026_50d_frank-at-the-gym — Kaven wordmark removal report

Source: `kaven_batch/videos/rank026_50d_frank-at-the-gym.mp4` (720x1280, 30 fps, 4077 frames, 2:16, audio).
Output: `kaven_batch/results/rank026_50d_frank-at-the-gym.mp4`.
Config / rects: `kaven_batch/results/work/rank026_50d_frank-at-the-gym/`.

The ad is a 3D-animated story (Frank and the narrator at the gym). The Kaven bottle appears in seven shots, all in the
second half. The wordmark was removed from every frame where any of it shows, 376 frames in all. "DENSITY CREAM",
"BARBER-GRADE FORMULA", "10-DAY HOLD", "30ml" and the gold dash all stay, as do every caption and overlay, the
people, and the other products.

## How the shots were found

- Read all 12 overview sheets (one thumb every 15 frames).
- Ran a frame-difference cut detector over the whole video (89 cuts) and listed the shots that no thumb landed on.
  There was one, 3129-3133 (a cap on a closet shelf, no product), and I checked it frame by frame.
- Dumped the frames around every product shot and checked each shot boundary frame by frame. All are hard cuts, so
  no wordmark ghosts through a crossfade.

## Edited shots

| Inst. | Shot | Frames | Time | Notes |
|---|---|---|---|---|
| A | Frank holds the bottle up in the locker room (small wordmark, ~48 px wide, hand-held and moving) | 2315-2360 | 1:17.2 - 1:18.7 | The tracker missed 2315-2317, so those frames have keyframes (the detector refined them). 2318-2325 are motion-blurred and the tracker followed them fine. |
| B | Hand-held close-up of the bottle (large wordmark, ~185 px) | 2361-2390 | 1:18.7 - 1:19.7 | Tracked on every frame. |
| C | Bottle on the bathroom counter next to the phone showing 10:00 | 2517-2553 | 1:23.9 - 1:25.1 | Tracked on every frame. |
| D | Lab product shot with hair swatches | 3615-3710 | 2:00.5 - 2:03.7 | Tracked on every frame. The captions sit below the bottle text and are untouched. |
| E | Bottle on the gym bench | 3711-3750 | 2:03.7 - 2:05.0 | Tracked on every frame. |
| F | Bottle on the pedestal with hair strands | 3877-3914 | 2:09.2 - 2:10.5 | Tracked on every frame. The "NOT IN ANY / DRUGSTORE." caption is below the wordmark and untouched. |
| G, H, I | End card, three bottles (left, middle, right) | 3988-4076 | 2:12.9 - 2:15.9 (end) | Slow zoom. Each bottle tracked on every frame. The left and right wordmarks are tilted about -4.5° and +3°. "UP TO 70% OFF", "60-DAY MONEY-BACK GUARANTEE" and "SHOP NOW" are untouched. |

Edited runs as `check.py` lists them: 2315-2390, 2517-2553, 3615-3750, 3877-3914, 3988-4076.

## Checks done

- `viz.py` on every instance: every box sits on the letters (after the 3 keyframes in A).
- `ba.py` before/after pairs: the first, middle, last and blurred frames of every shot, zoomed in. No letter remnants
  or patch edges, and the bottle's vertical highlights run straight through the cleaned area.
- `sweep.py` of every edited frame of all 9 instances: clean, with no flicker.
- Frame-to-frame change inside the cleaned areas was also measured. On the static shots (B-I) it stays under one grey
  level (0.2-0.8 mean), the level of the grain, so it cannot be seen. In A it stays below the motion of the surrounding
  frame.

## Left as is (deliberately)

- **1:17.0 - 1:17.1 (2309-2314):** a heavy blur transition into the locker-room shot. The bottle is only a dark blob.
  With 6x high-pass contrast no letter structure is visible, so there is nothing to remove.
- **1:23.5 - 1:23.9 (2505-2516):** the bottle on the sink in the wide bathroom shot shows its blank side. There is no
  wordmark in these frames.
- **No other Kaven logo appears.** No caption, sticker, screenshot, clothing or graphic in this video carries the Kaven
  name or logo. The red word labels (FIBERS, SPRAY, STREAK, POWDER, CAP'S, CAP, BALD) and the 4.8-star review screen
  have no logo and were not touched.

## Weak frames

None found. The hardest frames were A's motion-blurred start (2315-2325), and they come out clean at 2.5x zoom.

## Re-render with the fixed renderer

The video was re-rendered after merging the kit update from `kaven-logo-batch` (`render.py` now writes cleaned pixels
through `klib.apply_edit`, so no outline of the removed letters can survive).
- The old render already passed the new letter-outline test (median 0.17, worst 0.61). The new one is median 0.05,
  worst 0.69 at frame 2327 (a hand-held, motion-blurred frame of shot A), against a limit of 2.0. With heavy contrast
  stretching, the rendered frames (2318, 2327, 2345, 2375, 3730, 4040) show no letter outline.
- The gym-bench shot (E) is effectively a still image: most consecutive source frames are identical. It now uses
  `"still": ["E"]` (the same grain on every frame). On identical source frames the cleaned area changes by 0.06 grey
  levels (median), down from about 0.3. The other shots move (the end card zooms), so their grain stays per frame.

## check.py output (re-render)

```
frames: source 4077  output 4077   audio track: source 135.91s  output 135.91s   (container duration: source 136.02s, output 135.91s - informational)
outside edits mean |dY|: median 0.53, worst 1.26 at frame 1500  (re-encode noise is ~0.3-1.5)
letter-outline test inside edits: median 0.05, worst 0.69 at frame 2327  (must be < 2.0)
edited runs (frames / time):
  2315-2390  (1:17.2 - 1:19.7)  76 frames
  2517-2553  (1:23.9 - 1:25.1)  37 frames
  3615-3750  (2:00.5 - 2:05.0)  136 frames
  3877-3914  (2:09.2 - 2:10.5)  38 frames
  3988-4076  (2:12.9 - 2:15.9)  89 frames
RESULT: OK
```

The output file is about 40 MB (the source is 19 MB) because `render.py` encodes at CRF 17 with preset slow.
