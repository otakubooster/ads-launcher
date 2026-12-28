"""fill_glow.py WD [frames]   same as fill.py, plus one opt-in config knob:
    "glow": {"A": ["776-835", 900]}   frames of instance A where thin bright structures that are NOT the wordmark
                                       (lightning bolts, sparks, light streaks) touch the clean rows above/below the logo.
fill.py samples those bright pixels and drags them down the column as a vertical streak. For the listed frames, thin
bright strokes (top-hat on brightness, plus a small halo) are left out of the clean samples, and a column whose samples
were all left out takes its edge colour from the nearest good columns on each side (linear across x), so the surface
light around the stroke continues smoothly and the stroke itself is not dragged into the cleaned area.
Frames/instances not listed are cleaned exactly as fill.py does (same code). Writes the same WD/edits/."""
import sys, os, json, cv2, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import klib
import fill as kfill

def glow_mask(P, h):
    g = cv2.cvtColor(P, cv2.COLOR_BGR2GRAY).astype(np.float32)
    k = int(max(15, 0.6 * h)) | 1
    th = g - cv2.morphologyEx(g, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k, k)))
    core = (th > 14).astype(np.uint8)
    return cv2.dilate(core, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))).astype(bool)

def clean_one_glow(img, ent, cfg, name, i, rng):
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
    other = cv2.dilate(kfill.textbin_any(P.astype(np.uint8), h).astype(np.uint8), np.ones((5, 5), np.uint8)).astype(bool) | glow_mask(P.astype(np.uint8), h)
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
    xs_seg = np.array(sorted(SEG))
    for V, k in ((VA, 2), (VB, 3)):
        good = [x for x in xs_seg if not np.isnan(V[x, 0])]
        if good and len(good) < len(xs_seg):
            for c in range(3): V[xs_seg, c] = np.interp(xs_seg, good, V[good, c])
            for x in xs_seg:
                s = list(SEG[x])
                if s[k] is None: s[k] = s[0] - 3 if k == 2 else s[1] + 2
                SEG[x] = tuple(s)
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
    nz = cv2.GaussianBlur(rng.normal(0, 1, reg.shape).astype(np.float32), (0, 0), 0.6)
    nz *= sd / max(1e-6, float(np.std(nz))) * 0.7
    fill = fill + nz[..., None]
    alpha = np.clip(cv2.GaussianBlur(reg.astype(np.float32), (0, 0), 0.8) * 1.6, 0, 1); alpha[reg] = 1.0
    F = cv2.warpAffine(fill, Mi, (W, H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT)
    A = cv2.warpAffine(alpha, Mi, (W, H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=0)
    out = img.astype(np.float32) * (1 - A[..., None]) + F * A[..., None]
    return np.clip(out + 0.5, 0, 255).astype(np.uint8)


_orig_clean_one = kfill.clean_one

def clean_one(img, ent, cfg, name, i, rng):
    frames = set()
    for v in cfg.get("glow", {}).get(name, []): frames.update(klib.parse_spec(str(v)))
    if i in frames: return clean_one_glow(img, ent, cfg, name, i, rng)
    return _orig_clean_one(img, ent, cfg, name, i, rng)

kfill.clean_one = clean_one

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
    with Pool(int(os.environ.get("FILL_PROCS", "4"))) as pool:
        for i, bb in pool.imap_unordered(kfill.work, jobs, chunksize=4):
            if bb is None: idx.pop(i, None)
            else: idx[i] = bb
    klib.save_edits_index(wd, idx)
    print("cleaned frames:", len(frames), "| total edited frames in this video:", len(idx))
