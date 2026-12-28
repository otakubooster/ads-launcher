"""check.py WD OUT.mp4 [sheet.jpg]  -> verifies the rendered file against the source:
frame count, duration, audio, and that pixels outside the edited rectangles are unchanged (re-encode noise only).
Lists the edited frame runs with times. With sheet.jpg, also writes a 1x sheet (from the OUTPUT file) of the
first/middle/last frame of every edited run, for a final look at normal size."""
import sys, os, re, subprocess, cv2, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import klib

wd, out = sys.argv[1], sys.argv[2]; sheet = sys.argv[3] if len(sys.argv) > 3 else None
cfg = klib.load_cfg(wd); W, H = cfg["W"], cfg["H"]; idx = klib.edits_index(wd)
info = subprocess.run([klib.ffmpeg(), "-hide_banner", "-i", out], capture_output=True, text=True, errors="replace").stderr
dur = re.search(r"Duration: (\d+):(\d+):([\d.]+)", info); dur = int(dur.group(1)) * 3600 + int(dur.group(2)) * 60 + float(dur.group(3))
audio = any("Audio:" in l for l in info.splitlines())
def atime(f):
    e = subprocess.run([klib.ffmpeg(), "-hide_banner", "-i", f, "-map", "0:a:0", "-c", "copy", "-f", "null", "-"], capture_output=True, text=True, errors="replace").stderr
    t = re.findall(r"time=(\d+):(\d+):([\d.]+)", e)
    return int(t[-1][0]) * 3600 + int(t[-1][1]) * 60 + float(t[-1][2]) if t else None
a_src, a_out = (atime(cfg["video"]), atime(out)) if cfg["audio"] else (None, None)
ks = sorted(idx); runs = []
for k in ks:
    if runs and k == runs[-1][1] + 1: runs[-1][1] = k
    else: runs.append([k, k])
picks = set()
for a, b in runs: picks.update({a, (a + b) // 2, b})
ocfg = dict(cfg, video=os.path.abspath(out))
src, dst = klib.decode(cfg), klib.decode(ocfg)
n = 0; worst = (0, -1); diffs = []; shots = {}; ghosts = []
for (i, sb), (j, db) in zip(src, dst):
    s = np.frombuffer(sb, np.uint8)[:W * H].reshape(H, W).astype(np.int16); d = np.frombuffer(db, np.uint8)[:W * H].reshape(H, W).astype(np.int16)
    keep = np.ones((H, W), bool)
    if i in idx: x0, y0, x1, y1 = idx[i]; keep[max(0, y0 - 4):y1 + 4, max(0, x0 - 4):x1 + 4] = False
    m = float(np.abs(d - s)[keep].mean()); diffs.append(m)
    if m > worst[0]: worst = (m, i)
    if i in idx:
        # ghost test: inside the removed letters, does the output still differ from the cleaned frame more than the
        # untouched pixels of the same box differ from the original? (an outline of the letters shows up as a gap)
        x0, y0, x1, y1 = idx[i]; op, cp = klib.edit_paths(wd, i); o, c = cv2.imread(op), cv2.imread(cp)
        yo = klib.bgr2yuv_f(o)[0]; yn = klib.bgr2yuv_f(c)[0]; dd = d[y0:y1, x0:x1].astype(np.float32)
        let = np.abs(yo - yn) > 8; same = np.abs(c.astype(np.int16) - o.astype(np.int16)).max(axis=2) == 0
        if let.sum() >= 30 and same.sum() >= 30:
            ghosts.append((abs(float((dd - yn)[let].mean() - (dd - yo)[same].mean())), i))
    if sheet and i in picks: shots[i] = klib.yuv2bgr(db, W, H)
    n += 1
ndst = sum(1 for _ in klib.decode(ocfg)) if n == cfg["nframes"] else n
print(f"frames: source {cfg['nframes']}  output {ndst}   audio track: source {a_src}s  output {a_out}s   (container duration: source {cfg['duration']}s, output {dur}s - informational)")
print(f"outside edits mean |dY|: median {np.median(diffs):.2f}, worst {worst[0]:.2f} at frame {worst[1]}  (re-encode noise is ~0.3-1.5)")
gw = max(ghosts) if ghosts else (0.0, -1)
print(f"letter-outline test inside edits: median {np.median([g for g, _ in ghosts]) if ghosts else 0:.2f}, worst {gw[0]:.2f} at frame {gw[1]}  (must be < 2.0)")
print("edited runs (frames / time):")
for a, b in runs: print(f"  {a}-{b}  ({klib.tstr(a, cfg['fps'])} - {klib.tstr(b, cfg['fps'])})  {b - a + 1} frames")
ok = ndst == cfg["nframes"] and audio == cfg["audio"] and (not cfg["audio"] or (a_src is not None and a_out is not None and abs(a_src - a_out) < 0.05)) and np.median(diffs) < 2 and gw[0] < 2.0
print("RESULT:", "OK" if ok else "PROBLEM - investigate")
if sheet and shots:
    ims = [klib.label(shots[i], f"#{i} {klib.tstr(i, cfg['fps'])}", 0.5) for i in sorted(shots)]
    cv2.imwrite(sheet, klib.tile(ims, min(6, len(ims))), [cv2.IMWRITE_JPEG_QUALITY, 92]); print("sheet:", sheet)
