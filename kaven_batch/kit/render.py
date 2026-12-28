"""render.py WD OUT.mp4 [crf]  -> final video. Every frame is decoded straight from the source; only the edited
rectangles change (klib.apply_edit): untouched pixels keep the exact source values, and cleaned pixels get the
cleaned value with no trace of the removed letters (no outline, even where the letters were clipped in RGB).
Audio is copied unchanged. Colour tags are copied from the source inside the H.264 stream."""
import sys, os, subprocess, cv2, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import klib

wd, out = sys.argv[1], sys.argv[2]; crf = sys.argv[3] if len(sys.argv) > 3 else "17"
cfg = klib.load_cfg(wd); W, H = cfg["W"], cfg["H"]; idx = klib.edits_index(wd)
col = cfg.get("color") or {}
xp = []
ok_space = {"bt709", "bt470bg", "smpte170m", "smpte240m", "fcc", "bt2020nc", "bt2020c"}
ok_prim = {"bt709", "bt470m", "bt470bg", "smpte170m", "smpte240m", "film", "bt2020"}
ok_trc = {"bt709", "bt470m", "bt470bg", "smpte170m", "smpte240m", "linear", "bt2020-10", "bt2020-12"}
if col.get("space") in ok_space: xp.append(f"colormatrix={col['space']}")
if col.get("primaries") in ok_prim: xp.append(f"colorprim={col['primaries']}")
if col.get("trc") in ok_trc: xp.append(f"transfer={col['trc']}")
pix = klib.pix_in(cfg)
xp.append("range=pc" if (col.get("range") == "pc" or pix == "yuvj420p") else "range=tv")
cmd = [klib.ffmpeg(), "-hide_banner", "-loglevel", "error", "-y",
       "-f", "rawvideo", "-pix_fmt", pix, "-s", f"{W}x{H}", "-framerate", str(cfg["fps"]), "-i", "-",
       "-i", cfg["video"], "-map", "0:v:0", "-map", "1:a:0?",
       "-c:v", "libx264", "-preset", "slow", "-crf", crf, "-pix_fmt", pix, "-x264-params", ":".join(xp),
       "-c:a", "copy", "-movflags", "+faststart", out]
enc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
n = edited = 0
for i, b in klib.decode(cfg):
    f = np.frombuffer(b, np.uint8).copy()
    if i in idx:
        x0, y0, x1, y1 = idx[i]; op, cp = klib.edit_paths(wd, i)
        o, c = cv2.imread(op), cv2.imread(cp)
        Yp = f[:W * H].reshape(H, W); Up = f[W * H:W * H * 5 // 4].reshape(H // 2, W // 2); Vp = f[W * H * 5 // 4:].reshape(H // 2, W // 2)
        klib.apply_edit(Yp, Up, Vp, (x0, y0, x1, y1), o, c)
        edited += 1
    enc.stdin.write(f.tobytes()); n += 1
enc.stdin.close(); rc = enc.wait()
print(f"rendered {n} frames ({edited} edited) -> {out}  exit={rc}")
if n != cfg["nframes"]: print("WARNING: frame count differs from config", cfg["nframes"])
