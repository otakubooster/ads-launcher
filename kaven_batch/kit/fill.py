"""fill.py WD [frames]   frames = '120-180,200' (default: every frame in rects.json)
Removes the wordmark inside each rect of rects.json. The product is treated as a cylinder: inside a rotated patch aligned
with the text, each column is rebuilt by interpolating between clean pixels just above and below the logo (so vertical
highlights continue through), then matched grain is added and the patch is feathered back in.
Writes WD/edits/o_XXXXXX.png + c_XXXXXX.png (original / cleaned crop) and WD/edits/index.json.
config knobs:  "blur": {"A": [frames]}  wider margins for motion-blurred frames
               "pad":  {"A": [extra_x_px, extra_y_px]}  extra margin for an instance (e.g. a glow around the letters)
               "captions": [{"a": f0, "b": f1, "y0": row0, "y1": row1}]  rows of burned-in white captions that may pass
                           over a logo region in frames f0..f1; their pixels are restored after cleaning"""
import sys, os, json, cv2, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import klib

def textbin_any(P, h):
    return klib.textbin(P, h, "light").astype(bool)

def clean_one(img, ent, cfg, name, i, rng):
    H, W = img.shape[:2]
    cx, cy, w, h, a = ent["r"]
    mx, my = 3 + 0.05 * w, 2.5 + 0.12 * h
    if i in set(cfg.get("blur", {}).get(name, [])): mx, my = 4 + 0.1 * w, 3 + 0.3 * h
    ex = cfg.get("pad", {}).get(name, [0, 0]); mx += ex[0]; my += ex[1]
    hw, hh = int(np.ceil(w / 2 + mx + 6)), int(np.ceil(h / 2 + my + 14))
    M = cv2.getRotationMatrix2D((cx, cy), a, 1.0); M[0, 2] += hw - cx; M[1, 2] += hh - cy; Mi = cv2.invertAffineTransform(M)
    P = cv2.warpAffine(img, M, (2 * hw, 2 * hh), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE).astype(np.float32)
    reg = np.zeros((2 * hh, 2 * hw), np.uint8)
    x0, x1 = int(round(hw - w / 2 - mx)), int(round(hw + w / 2 + mx)); y0, y1 = int(round(hh - h / 2 - my)), int(round(hh + h / 2 + my))
    reg[y0:y1, x0:x1] = 1
    if ent.get("mask") and os.path.exists(ent["mask"]):
        m = cv2.imread(ent["mask"], 0)
        mp = cv2.warpAffine(m, M, (2 * hw, 2 * hh), flags=cv2.INTER_LINEAR) > 60
        reg |= cv2.dilate(mp.astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)))
    reg = reg.astype(bool)
    other = cv2.dilate(textbin_any(P.astype(np.uint8), h).astype(np.uint8), np.ones((5, 5), np.uint8)).astype(bool)
    clean = ~reg & ~other
    fill = P.copy(); havep = np.zeros(reg.shape, bool)
    VA = np.full((2 * hw, 3), np.nan, np.float32); VB = np.full((2 * hw, 3), np.nan, np.float32); SEG = {}
    reach = int(max(9, 0.35 * h))
    for x in range(2 * hw):
        col = reg[:, x]
        if not col.any(): continue
        ys = np.nonzero(col)[0]; ya, yb = ys.min(), ys.max() + 1
        up = [y for y in range(ya - 1, max(-1, ya - reach), -1) if clean[y, x]][:5]
        dn = [y for y in range(yb, min(2 * hh, yb + reach)) if clean[y, x]][:5]
        if up: VA[x] = np.median(P[up, x], 0)
        if dn: VB[x] = np.median(P[dn, x], 0)
        SEG[x] = (ya, yb, (np.mean(up) if up else None), (np.mean(dn) if dn else None))
    def sm(V):
        out = V.copy(); k = np.exp(-0.5 * (np.arange(-3, 4) / 1.2) ** 2)
        for x in range(len(V)):
            acc, wt = np.zeros(3), 0.0
            for d, kw in zip(range(-3, 4), k):
                if 0 <= x + d < len(V) and not np.isnan(V[x + d, 0]): acc += kw * V[x + d]; wt += kw
            if wt > 0: out[x] = acc / wt
        return out
    VA, VB = sm(VA), sm(VB)
    for x, (ya, yb, pa, pb) in SEG.items():
        va, vb = VA[x], VB[x]
        if np.isnan(va[0]) and np.isnan(vb[0]): continue
        if np.isnan(va[0]): va = vb; pa = None
        if np.isnan(vb[0]): vb = va; pb = None
        ta = pa if pa is not None else ya - 1; tb = pb if pb is not None else yb
        yy = np.arange(ya, yb, dtype=np.float32)
        u = np.clip((yy - ta) / max(1e-3, tb - ta), 0, 1)[:, None]
        fill[ya:yb, x] = (1 - u) * va + u * vb; havep[ya:yb, x] = True
    miss = reg & ~havep
    if miss.any():
        fill = cv2.inpaint(np.clip(fill, 0, 255).astype(np.uint8), miss.astype(np.uint8), 3, cv2.INPAINT_TELEA).astype(np.float32)
    g = cv2.cvtColor(np.clip(P, 0, 255).astype(np.uint8), cv2.COLOR_BGR2GRAY).astype(np.float32)
    hp = g - cv2.GaussianBlur(g, (0, 0), 1.0)
    ring = cv2.dilate(reg.astype(np.uint8), np.ones((9, 9), np.uint8)).astype(bool) & clean
    sd = float(np.clip(1.4826 * np.median(np.abs(hp[ring] - np.median(hp[ring]))) if ring.sum() > 20 else 1.0, 0.3, 2.5))
    # "still": [names] -> same grain pattern on every frame (for still graphics / end cards, avoids shimmer);
    # "grain": {name: k} -> grain strength (default 0.7, 0 = none)
    if name in cfg.get("still", []):
        import zlib; rng = np.random.default_rng(zlib.crc32(name.encode()))
    nz = cv2.GaussianBlur(rng.normal(0, 1, reg.shape).astype(np.float32), (0, 0), 0.6)
    nz *= sd / max(1e-6, float(np.std(nz))) * float(cfg.get("grain", {}).get(name, 0.7))
    fill = fill + nz[..., None]
    alpha = np.clip(cv2.GaussianBlur(reg.astype(np.float32), (0, 0), 0.8) * 1.6, 0, 1); alpha[reg] = 1.0
    F = cv2.warpAffine(fill, Mi, (W, H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT)
    A = cv2.warpAffine(alpha, Mi, (W, H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=0)
    out = img.astype(np.float32) * (1 - A[..., None]) + F * A[..., None]
    return np.clip(out + 0.5, 0, 255).astype(np.uint8)

def protect(wd, cfg, i):
    """burned-in caption pixels (white, static over neighbouring frames, dark outline) inside configured caption bands"""
    bands = [c for c in cfg.get("captions", []) if c.get("a", 0) <= i <= c.get("b", 10**9)]
    if not bands: return None
    H, W = cfg["H"], cfg["W"]
    def white(j):
        im = cv2.imread(klib.fpath(wd, j))
        if im is None: return None
        hsv = cv2.cvtColor(im, cv2.COLOR_BGR2HSV); g = cv2.cvtColor(im, cv2.COLOR_BGR2GRAY)
        m = np.zeros((H, W), bool)
        for c in bands: m[c["y0"]:c["y1"]] = True
        return (g > 200) & (hsv[..., 1] < 50) & m, g
    ws = {j: white(j) for j in range(i - 2, i + 3)}; ws = {j: v for j, v in ws.items() if v is not None}
    a = np.ones((H, W), bool); b = np.ones((H, W), bool)
    for j in range(i - 2, i + 1):
        if j in ws: a &= ws[j][0]
    for j in range(i, i + 3):
        if j in ws: b &= ws[j][0]
    st = (a | b).astype(np.uint8); g = ws[i][1]
    n, lab = cv2.connectedComponents(cv2.dilate(st, np.ones((3, 3), np.uint8)))
    m = np.zeros((H, W), np.uint8)
    for j in range(1, n):
        c = (lab == j).astype(np.uint8)
        ring = cv2.dilate(c, np.ones((5, 5), np.uint8)).astype(bool) & ~c.astype(bool)
        if ring.sum() and np.median(g[ring]) < 80: m |= c & st
    m = cv2.dilate(m, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)))
    return np.clip(cv2.GaussianBlur(m.astype(np.float32), (0, 0), 0.8) * 1.5, 0, 1)

def work(args):
    wd, i, ents = args
    cfg = klib.load_cfg(wd); rng = np.random.default_rng(1000 + i)
    orig = klib.load(wd, i); img = orig.copy()
    for name, ent in ents: img = clean_one(img, ent, cfg, name, i, rng)
    pm = protect(wd, cfg, i)
    if pm is not None:
        img = np.clip(img.astype(np.float32) * (1 - pm[..., None]) + orig.astype(np.float32) * pm[..., None] + 0.5, 0, 255).astype(np.uint8)
    diff = np.any(img != orig, axis=2)
    op, cp = klib.edit_paths(wd, i)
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
    wd = sys.argv[1]; R = json.load(open(os.path.join(wd, "rects.json")))
    frames = sorted({int(k) for d in R.values() for k in d})
    if len(sys.argv) > 2 and sys.argv[2]: want = set(klib.parse_spec(sys.argv[2])); frames = [i for i in frames if i in want]
    missing = [i for i in frames if not klib.have(wd, i)]
    if missing: sys.exit(f"{len(missing)} frames are not dumped (first {missing[0]}): run dump.py first")
    os.makedirs(os.path.join(wd, "edits"), exist_ok=True)
    jobs = [(wd, i, [(n, d[str(i)]) for n, d in R.items() if str(i) in d]) for i in frames]
    idx = klib.edits_index(wd)
    # frames that had an edit before but are no longer in rects.json for this run's range are left as they are
    with Pool(int(os.environ.get("FILL_PROCS", "4"))) as pool:
        for i, bb in pool.imap_unordered(work, jobs, chunksize=4):
            if bb is None: idx.pop(i, None)
            else: idx[i] = bb
    klib.save_edits_index(wd, idx)
    print("cleaned frames:", len(frames), "| total edited frames in this video:", len(idx))
