"""Shared helpers for the logo-removal kit. Every script takes a work dir (WD) that holds config.json."""
import cv2, numpy as np, json, os, subprocess, shutil, re, sys

# ---------------------------------------------------------------- ffmpeg / config / frames
def ffmpeg():
    p = os.environ.get("FFMPEG")
    if p: return p
    try:
        import imageio_ffmpeg
        return imageio_ffmpeg.get_ffmpeg_exe()
    except Exception:
        p = shutil.which("ffmpeg")
        if p: return p
    sys.exit("ffmpeg not found: pip install imageio-ffmpeg (or set FFMPEG)")

def load_cfg(wd): return json.load(open(os.path.join(wd, "config.json")))
def save_cfg(wd, c): json.dump(c, open(os.path.join(wd, "config.json"), "w"), indent=1)
def fpath(wd, i): return os.path.join(wd, "frames", f"f_{i:06d}.png")
def have(wd, i): return os.path.exists(fpath(wd, i))
def load(wd, i):
    im = cv2.imread(fpath(wd, i))
    if im is None: sys.exit(f"frame {i} is not dumped: run dump.py {wd} <a> <b> first")
    return im

def tstr(i, fps):
    t = i / fps_float(fps); return f"{int(t//60)}:{t%60:04.1f}"
def fps_float(fps):
    if isinstance(fps, (int, float)): return float(fps)
    if "/" in fps: a, b = fps.split("/"); return float(a) / float(b)
    return float(fps)

def parse_spec(spec):
    """'12,15,20-30' -> sorted list of ints"""
    out = set()
    for part in str(spec).split(","):
        part = part.strip()
        if not part: continue
        if "-" in part: a, b = part.split("-"); out.update(range(int(a), int(b) + 1))
        else: out.add(int(part))
    return sorted(out)

# ---------------------------------------------------------------- decoding (raw YUV, frame-exact)
def pix_in(cfg): return cfg.get("pix_fmt") if cfg.get("pix_fmt") in ("yuv420p", "yuvj420p") else "yuv420p"

def decode(cfg, start=0, stop=None):
    """yields (index, raw yuv420p bytes) for frames start..stop (inclusive)"""
    W, H = cfg["W"], cfg["H"]; fs = W * H * 3 // 2
    p = subprocess.Popen([ffmpeg(), "-hide_banner", "-loglevel", "error", "-i", cfg["video"], "-map", "0:v:0",
                          "-f", "rawvideo", "-pix_fmt", pix_in(cfg), "-fps_mode", "passthrough", "-"],
                         stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
    i = 0
    try:
        while True:
            b = p.stdout.read(fs)
            if len(b) < fs: break
            if stop is not None and i > stop: break
            if i >= start: yield i, b
            i += 1
    finally:
        p.kill(); p.wait()

def yuv2bgr(b, W, H):
    return cv2.cvtColor(np.frombuffer(b, np.uint8).reshape(H * 3 // 2, W), cv2.COLOR_YUV2BGR_I420)

def bgr2yuv_f(bgr):
    """float Y, U, V at full resolution; the inverse of OpenCV's YUV2BGR_I420 (BT.601, limited range)"""
    b, g, r = [bgr[..., k].astype(np.float32) for k in range(3)]
    Y = 16 + 0.257 * r + 0.504 * g + 0.098 * b
    U = 128 - 0.148 * r - 0.291 * g + 0.439 * b
    V = 128 + 0.439 * r - 0.368 * g - 0.071 * b
    return Y, U, V

# ---------------------------------------------------------------- wordmark detection (rotated patch)
def patch(img, cx, cy, ang, hw, hh):
    M = cv2.getRotationMatrix2D((cx, cy), ang, 1.0)
    M[0, 2] += hw - cx; M[1, 2] += hh - cy
    P = cv2.warpAffine(img, M, (int(round(2 * hw)), int(round(2 * hh))), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    return P, M, cv2.invertAffineTransform(M)

def textbin(P, h, polarity="light"):
    """thin light (or dark) strokes, ignoring vertical streaks longer than the text height"""
    g = cv2.cvtColor(P, cv2.COLOR_BGR2GRAY).astype(np.float32); hsv = cv2.cvtColor(P, cv2.COLOR_BGR2HSV)
    Lv = int(max(15, 1.7 * h)) | 1
    K = cv2.getStructuringElement(cv2.MORPH_RECT, (1, Lv))
    if polarity == "dark":
        th = cv2.morphologyEx(g, cv2.MORPH_CLOSE, K) - g
        T = max(30.0, 0.33 * float(np.percentile(th, 99.5)))
        return ((th > T) & (g < 150)).astype(np.uint8)
    th = g - cv2.morphologyEx(g, cv2.MORPH_OPEN, K)
    T = max(30.0, 0.33 * float(np.percentile(th, 99.5)))
    return ((th > T) & (hsv[..., 1] < 80) & (g > 65)).astype(np.uint8)

def select_line(B, hw, hh, w, h):
    px0, px1, py0, py1 = hw - w / 2, hw + w / 2, hh - h / 2, hh + h / 2
    xa, xb = int(max(0, px0 - 0.25 * w)), int(min(B.shape[1], px1 + 0.25 * w))
    rows = B[:, xa:xb].sum(1).astype(float)
    if rows.max() < 3: return None
    on = rows >= max(2.0, 0.05 * rows.max())
    runs, y = [], 0
    while y < len(on):
        if on[y]:
            s = y
            while y < len(on) and (on[y] or (y + 1 < len(on) and on[y + 1])): y += 1
            runs.append((s, y))
        y += 1
    best, bo = None, 0
    for s, e in runs:
        o = max(0, min(e, py1) - max(s, py0))
        if o > bo and (e - s) < 1.8 * h + 4: bo, best = o, (s, e)
    if best is None or bo < 0.3 * h: return None
    s, e = best
    L = np.zeros_like(B); L[s:e, xa:xb] = B[s:e, xa:xb]
    Lx = int(max(5, 0.14 * w))
    D = cv2.dilate(L, cv2.getStructuringElement(cv2.MORPH_RECT, (Lx, 1)))
    n, lab, st, _ = cv2.connectedComponentsWithStats(D)
    sel = np.zeros_like(B)
    for j in range(1, n):
        x, yy, ww, hh_, a = st[j]
        ho = max(0, min(x + ww, px1 + 0.12 * w) - max(x, px0 - 0.12 * w)) / max(1, ww)
        if ho >= 0.5 and a >= 6: sel |= ((lab == j) & (L > 0)).astype(np.uint8)
    return sel if sel.sum() >= 8 else None

def deskew(sel):
    ys, xs = np.nonzero(sel)
    if len(xs) < 20: return 0.0
    xs = xs - xs.mean(); ys = ys - ys.mean(); best, bv = 0.0, -1
    for d in np.arange(-10, 10.01, 0.5):
        t = np.deg2rad(d); yp = ys * np.cos(t) - xs * np.sin(t)
        hst = np.bincount(np.round(yp - yp.min()).astype(int))
        v = float((hst.astype(float) ** 2).sum())
        if v > bv: bv, best = v, d
    return best

def detect(img, r, polarity="light"):
    """refine rect r=(cx,cy,w,h,ang) on img; returns (rect, image-space letter mask, letter px) or None"""
    H, W = img.shape[:2]
    cx, cy, w, h, ang = r
    hw, hh = w / 2 + 0.4 * w + 8, h / 2 + 1.0 * h + 6
    P, M, Mi = patch(img, cx, cy, ang, hw, hh)
    sel = select_line(textbin(P, h, polarity), hw, hh, w, h)
    if sel is None: return None
    d = float(np.clip(deskew(sel), -8, 8))
    ang2 = ang + d
    P, M, Mi = patch(img, cx, cy, ang2, hw, hh)
    sel = select_line(textbin(P, h, polarity), hw, hh, w, h)
    if sel is None: return None
    ys, xs = np.nonzero(sel)
    x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    c = Mi @ np.array([(x0 + x1) / 2, (y0 + y1) / 2, 1.0])
    m = cv2.warpAffine(sel * 255, Mi, (W, H), flags=cv2.INTER_LINEAR) > 60
    return np.array([c[0], c[1], x1 - x0, y1 - y0, ang2], float), m, int(sel.sum())

def rect_pts(r, mx=0.0, my=0.0):
    """corners of rect r (plus margins) in image coords, same convention as patch()"""
    cx, cy, w, h, a = r
    Mi = cv2.invertAffineTransform(cv2.getRotationMatrix2D((cx, cy), a, 1.0))
    c = np.array([[cx - w/2 - mx, cy - h/2 - my], [cx + w/2 + mx, cy - h/2 - my], [cx + w/2 + mx, cy + h/2 + my], [cx - w/2 - mx, cy + h/2 + my]])
    return np.round(c @ Mi[:, :2].T + Mi[:, 2]).astype(np.int32)

# ---------------------------------------------------------------- edits (crops of original + cleaned frame)
def edits_index(wd):
    p = os.path.join(wd, "edits", "index.json")
    return {int(k): v for k, v in json.load(open(p)).items()} if os.path.exists(p) else {}

def save_edits_index(wd, idx):
    os.makedirs(os.path.join(wd, "edits"), exist_ok=True)
    json.dump({str(k): v for k, v in sorted(idx.items())}, open(os.path.join(wd, "edits", "index.json"), "w"), indent=0)

def edit_paths(wd, i):
    return os.path.join(wd, "edits", f"o_{i:06d}.png"), os.path.join(wd, "edits", f"c_{i:06d}.png")

def compose(wd, i, idx=None):
    """(original, cleaned) full frames for a dumped frame"""
    idx = edits_index(wd) if idx is None else idx
    o = load(wd, i); c = o.copy()
    if i in idx:
        x0, y0, x1, y1 = idx[i]; c[y0:y1, x0:x1] = cv2.imread(edit_paths(wd, i)[1])
    return o, c

def label(im, text, scale=0.5):
    im = im.copy(); (tw, th), _ = cv2.getTextSize(text, cv2.FONT_HERSHEY_SIMPLEX, scale, 1)
    cv2.rectangle(im, (0, 0), (tw + 8, th + 8), (0, 0, 0), -1)
    cv2.putText(im, text, (4, th + 4), cv2.FONT_HERSHEY_SIMPLEX, scale, (0, 255, 255), 1, cv2.LINE_AA)
    return im

def tile(ims, cols, pad=3):
    if not ims: return np.zeros((10, 10, 3), np.uint8)
    h = max(i.shape[0] for i in ims); w = max(i.shape[1] for i in ims)
    ims = [cv2.copyMakeBorder(i, 0, h - i.shape[0] + pad, 0, w - i.shape[1] + pad, cv2.BORDER_CONSTANT) for i in ims]
    while len(ims) % cols: ims.append(np.zeros_like(ims[0]))
    return np.vstack([np.hstack(ims[k:k + cols]) for k in range(0, len(ims), cols)])

def _interp_residual(r, keep, sigma):
    """smooth estimate of r inside the edited area, taken from the untouched pixels around it (normalised blur)"""
    num = cv2.GaussianBlur(r * keep, (0, 0), sigma); den = cv2.GaussianBlur(keep, (0, 0), sigma)
    fb = float((r * keep).sum() / keep.sum()) if keep.sum() > 0 else 0.0
    return np.where(den > 0.02, num / np.maximum(den, 1e-6), fb).astype(np.float32)

def apply_edit(Yp, Up, Vp, box, o, c):
    """Write one cleaned crop into the source YUV planes (in place).
    Untouched pixels (cleaned == original) keep the exact source values. Inside the cleaned area the output is the
    cleaned value plus the source's own YUV<->RGB round-trip residual interpolated from the untouched pixels around it.
    (Adding only cleaned-minus-original would carry over the residual of the removed letters wherever they were
    clipped in RGB, i.e. a faint outline of the logo on very bright or saturated letters.)"""
    x0, y0, x1, y1 = box
    yo, uo, vo = bgr2yuv_f(o); yn, un, vn = bgr2yuv_f(c)
    d = np.abs(c.astype(np.int16) - o.astype(np.int16)).max(axis=2).astype(np.float32)
    w = np.clip(cv2.GaussianBlur(np.clip(d / 4.0, 0, 1), (5, 5), 0) * 1.5, 0, 1).astype(np.float32); w[d > 0] = np.maximum(w[d > 0], np.clip(d[d > 0] / 4.0, 0, 1))
    bw, bh = x1 - x0, y1 - y0; sig = max(3.0, 0.25 * min(bw, bh))
    s = Yp[y0:y1, x0:x1].astype(np.float32); r = s - yo
    rb = _interp_residual(r, 1 - w, sig)
    Yp[y0:y1, x0:x1] = np.clip(np.round(yn + (1 - w) * r + w * rb), 0, 255).astype(np.uint8)
    cs = (slice(y0 // 2, y1 // 2), slice(x0 // 2, x1 // 2)); sz = (bw // 2, bh // 2)
    w2 = cv2.resize(w, sz, interpolation=cv2.INTER_AREA)
    for P, po, pn in ((Up, uo, un), (Vp, vo, vn)):
        sc = P[cs].astype(np.float32); oh = cv2.resize(po, sz, interpolation=cv2.INTER_AREA); nh = cv2.resize(pn, sz, interpolation=cv2.INTER_AREA)
        rc = sc - oh; rcb = _interp_residual(rc, 1 - w2, max(2.0, sig / 2))
        P[cs] = np.clip(np.round(nh + (1 - w2) * rc + w2 * rcb), 0, 255).astype(np.uint8)
    return w
