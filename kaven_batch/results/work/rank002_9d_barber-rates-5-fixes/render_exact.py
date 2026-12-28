"""render_exact.py WD OUT.mp4 [crf]  (rank002) -> final video, same pipeline as kit/render.py (every frame decoded straight
from the source, only the edited rectangles change, same x264 settings and colour tags, audio copied unchanged), except
that frames with an exact change file edits/d_XXXXXX.npz (written by freeze.py) get it added to the source planes
directly: Y += dY, U += dU, V += dV. That avoids render.py's 8-bit BGR round trip, which clips (see freeze.py).
Other edited frames (none in rank002) fall back to render.py's method. check.py verifies the result as usual."""
import sys, os, subprocess, cv2, numpy as np
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "..", "kit"))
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
n = edited = exact = 0
add = lambda P, d: np.clip(np.round(P.astype(np.float32) + d), 0, 255).astype(np.uint8)
for i, b in klib.decode(cfg):
    f = np.frombuffer(b, np.uint8).copy()
    if i in idx:
        x0, y0, x1, y1 = idx[i]
        Yp = f[:W * H].reshape(H, W); Up = f[W * H:W * H * 5 // 4].reshape(H // 2, W // 2); Vp = f[W * H * 5 // 4:].reshape(H // 2, W // 2)
        cs = (slice(y0 // 2, y1 // 2), slice(x0 // 2, x1 // 2))
        dp = os.path.join(wd, "edits", f"d_{i:06d}.npz")
        if os.path.exists(dp):
            d = np.load(dp); Yp[y0:y1, x0:x1] = add(Yp[y0:y1, x0:x1], d["dY"]); Up[cs] = add(Up[cs], d["dU"]); Vp[cs] = add(Vp[cs], d["dV"]); exact += 1
        else:
            op, cp = klib.edit_paths(wd, i); o, c = cv2.imread(op), cv2.imread(cp)
            yo, uo, vo = klib.bgr2yuv_f(o); yn, un, vn = klib.bgr2yuv_f(c); sz = ((x1 - x0) // 2, (y1 - y0) // 2)
            Yp[y0:y1, x0:x1] = add(Yp[y0:y1, x0:x1], yn - yo)
            Up[cs] = add(Up[cs], cv2.resize(un - uo, sz, interpolation=cv2.INTER_AREA)); Vp[cs] = add(Vp[cs], cv2.resize(vn - vo, sz, interpolation=cv2.INTER_AREA))
        edited += 1
    enc.stdin.write(f.tobytes()); n += 1
enc.stdin.close(); rc = enc.wait()
print(f"rendered {n} frames ({edited} edited, {exact} with exact YUV changes) -> {out}  exit={rc}")
if n != cfg["nframes"]: print("WARNING: frame count differs from config", cfg["nframes"])
