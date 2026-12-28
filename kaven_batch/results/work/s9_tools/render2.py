"""render2.py = kit render.py with one fix: in pixels the edit changed, the cleaned value replaces the source
(Y_out = yn) instead of Y_src + (yn - yo). yo comes from a BGR crop that was clipped to 0..255 when it was decoded,
so for luma outside 16..235 (bright letters, dark halos) Y_src - yo is not zero and the old formula leaves a
letter-shaped fringe. Unchanged pixels keep the source values exactly, as before.
render.py WD OUT.mp4 [crf]  -> final video. Every frame is decoded straight from the source; only the edited
rectangles get the (cleaned - original) difference added in YUV, so untouched pixels keep the source values.
Audio is copied unchanged. Colour tags are copied from the source inside the H.264 stream."""
import sys, os, subprocess, cv2, numpy as np
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..', 'kit'))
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
        yo, uo, vo = klib.bgr2yuv_f(o); yn, un, vn = klib.bgr2yuv_f(c)
        Yp = f[:W * H].reshape(H, W); Up = f[W * H:W * H * 5 // 4].reshape(H // 2, W // 2); Vp = f[W * H * 5 // 4:].reshape(H // 2, W // 2)
        w = np.any(o != c, axis=2).astype(np.float32)            # 1 where the edit changed the pixel
        Ys = Yp[y0:y1, x0:x1].astype(np.float32)
        Yp[y0:y1, x0:x1] = np.clip(np.round(Ys * (1 - w) + yn * w), 0, 255).astype(np.uint8)
        cs = (slice(y0 // 2, y1 // 2), slice(x0 // 2, x1 // 2)); sz = ((x1 - x0) // 2, (y1 - y0) // 2)
        wc = cv2.resize(w, sz, interpolation=cv2.INTER_AREA)
        for P, n_, o_ in ((Up, un, uo), (Vp, vn, vo)):
            Ps = P[cs].astype(np.float32)
            dn = cv2.resize(n_ * w, sz, interpolation=cv2.INTER_AREA) / np.maximum(wc, 1e-6)   # cleaned chroma of changed px
            # changed share of the 2x2 block takes the cleaned chroma; untouched share keeps the source
            P[cs] = np.clip(np.round(np.where(wc > 0, Ps * (1 - wc) + wc * dn, Ps)), 0, 255).astype(np.uint8)
        edited += 1
    enc.stdin.write(f.tobytes()); n += 1
enc.stdin.close(); rc = enc.wait()
print(f"rendered {n} frames ({edited} edited) -> {out}  exit={rc}")
if n != cfg["nframes"]: print("WARNING: frame count differs from config", cfg["nframes"])
