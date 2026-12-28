"""fillx.py WD frames  -- kit fill.py plus burned-in caption protection for captions that sit ON the logo.
Caption = thick white glyphs (survive a 6x6 elliptical opening) + the near-black outline within 7 px of them.
Caption pixels are excluded from the fill sources and restored from the original after cleaning.
Applies caption protection to frames listed in config "capfix" (spec string); other frames = plain kit fill."""
import sys, os, json, cv2, numpy as np
K = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..', 'kit'); sys.path.insert(0, K)
import klib, fill

def capmask(img, dark=30, reach=7):
    g = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY); s = cv2.cvtColor(img, cv2.COLOR_BGR2HSV)[..., 1]
    white = ((g > 175) & (s < 80)).astype(np.uint8)
    thick = cv2.morphologyEx(white, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (6, 6)))
    cw = thick.copy()
    for _ in range(8): cw = cv2.dilate(cw, np.ones((3, 3), np.uint8)) & white
    if not cw.any(): return np.zeros(g.shape, bool)
    near = cv2.dilate(cw, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * reach + 1, 2 * reach + 1))).astype(bool)
    cw1 = cv2.dilate(cw, np.ones((3, 3), np.uint8)).astype(bool)
    dk = (near & (g < dark)).astype(np.uint8)
    dk = cv2.morphologyEx(dk, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3)))
    out = dk.astype(bool) | cw1
    return cv2.morphologyEx(out.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8)).astype(bool)

_tb = fill.textbin_any
CAP = {"on": False}
def textbin_any(P, h):
    m = _tb(P, h)
    if CAP["on"]: m = m | capmask(P)
    return m
fill.textbin_any = textbin_any

def work(args):
    wd, i, ents, capon = args
    cfg = klib.load_cfg(wd); rng = np.random.default_rng(1000 + i)
    orig = klib.load(wd, i); img = orig.copy(); CAP["on"] = capon
    for name, ent in ents: img = fill.clean_one(img, ent, cfg, name, i, rng)
    if capon:
        cm = capmask(orig).astype(np.float32)
        a = np.clip(cv2.GaussianBlur(cm, (0, 0), 0.6) * 1.3, 0, 1); a[cm > 0] = 1
        img = np.clip(img.astype(np.float32) * (1 - a[..., None]) + orig.astype(np.float32) * a[..., None] + 0.5, 0, 255).astype(np.uint8)
    pm = fill.protect(wd, cfg, i)
    if pm is not None:
        img = np.clip(img.astype(np.float32) * (1 - pm[..., None]) + orig.astype(np.float32) * pm[..., None] + 0.5, 0, 255).astype(np.uint8)
    diff = np.any(img != orig, axis=2); op, cp = klib.edit_paths(wd, i)
    if not diff.any():
        for p in (op, cp):
            if os.path.exists(p): os.remove(p)
        return i, None
    ys, xs = np.nonzero(diff); H, W = diff.shape
    x0 = max(0, xs.min() - 2) & ~1; y0 = max(0, ys.min() - 2) & ~1
    x1 = min(W, (xs.max() + 4) & ~1); y1 = min(H, (ys.max() + 4) & ~1)
    cv2.imwrite(op, orig[y0:y1, x0:x1]); cv2.imwrite(cp, img[y0:y1, x0:x1])
    return i, [int(x0), int(y0), int(x1), int(y1)]

if __name__ == "__main__":
    from multiprocessing import Pool
    wd = sys.argv[1]; R = json.load(open(os.path.join(wd, "rects.json"))); cfg = klib.load_cfg(wd)
    frames = sorted({int(k) for d in R.values() for k in d})
    if len(sys.argv) > 2 and sys.argv[2]: want = set(klib.parse_spec(sys.argv[2])); frames = [i for i in frames if i in want]
    os.makedirs(os.path.join(wd, "edits"), exist_ok=True)
    capf = set(klib.parse_spec(cfg.get("capfix", ""))) if cfg.get("capfix") else set()
    jobs = [(wd, i, [(n, d[str(i)]) for n, d in R.items() if str(i) in d], i in capf) for i in frames]
    idx = klib.edits_index(wd)
    with Pool(4) as pool:
        for i, bb in pool.imap_unordered(work, jobs, chunksize=4):
            if bb is None: idx.pop(i, None)
            else: idx[i] = bb
    klib.save_edits_index(wd, idx)
    print("cleaned frames:", len(frames), "(caption-protected:", len([i for i in frames if i in capf]), ") total edited:", len(idx))
