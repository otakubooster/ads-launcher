"""bandfill.py WD [frames]   (run from the repo root; KIT=path/to/kaven_batch/kit if elsewhere)
Cleans spin/whip-smear frames listed in config "bandfill", where the wordmark is a horizontal smear band rather than
letters (fill.py samples up to 5 rows above/below and treats glove as background, which leaves boxes and bars there).
  "bandfill": {"997": {"c": [cx, cy, ang], "x": [x0, x1], "y": [y0, y1], "na": 2, "nb": 2, "thr": 150, "sig": 3}}
x/y are offsets in the patch rotated by ang about (cx, cy) - same convention as fill.py (text horizontal).
Each column of the region is interpolated between the median of the na rows just above y0 and the nb rows just below
y1 (the dark gaps between smear bands). Source pixels brighter than thr (glove) are ignored; a column with no source on
one side uses the other. Sources are smoothed along the smear (Gaussian, sig px). Grain and feather as in fill.py.
Writes WD/edits/o_/c_ crops and updates WD/edits/index.json exactly like fill.py. Keep these frames out of rects.json
(config "exclude") so fill.py never overwrites them."""
import sys, os, json, cv2, numpy as np
sys.path.insert(0, os.environ.get("KIT", "kaven_batch/kit"))
import klib


def smooth(V, sig):
    n = len(V); out = np.full_like(V, np.nan)
    k = np.arange(-int(3 * sig) - 1, int(3 * sig) + 2); kw = np.exp(-0.5 * (k / sig) ** 2)
    for x in range(n):
        acc, wt = np.zeros(3), 0.0
        for d, w in zip(k, kw):
            if 0 <= x + d < n and not np.isnan(V[x + d, 0]): acc += w * V[x + d]; wt += w
        if wt > 1e-6: out[x] = acc / wt
    return out


def clean(img, s, rng):
    H, W = img.shape[:2]
    cx, cy, a = s["c"]; x0, x1 = s["x"]; y0, y1 = s["y"]
    na, nb = int(s.get("na", 2)), int(s.get("nb", 2)); thr = float(s.get("thr", 150)); sig = float(s.get("sig", 3.0))
    hw = int(np.ceil(max(abs(x0), abs(x1)) + 10)); hh = int(np.ceil(max(abs(y0), abs(y1)) + max(na, nb) + 10))
    M = cv2.getRotationMatrix2D((cx, cy), a, 1.0); M[0, 2] += hw - cx; M[1, 2] += hh - cy; Mi = cv2.invertAffineTransform(M)
    P = cv2.warpAffine(img, M, (2 * hw, 2 * hh), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE).astype(np.float32)
    g = cv2.cvtColor(np.clip(P, 0, 255).astype(np.uint8), cv2.COLOR_BGR2GRAY).astype(np.float32)
    X0, X1 = int(np.ceil(hw + x0)), int(np.floor(hw + x1)); Y0, Y1 = int(np.ceil(hh + y0)), int(np.floor(hh + y1))
    xs = np.arange(X0, X1 + 1)
    VA = np.full((len(xs), 3), np.nan, np.float32); VB = VA.copy()
    up_rows = list(range(Y0 - 1, Y0 - 1 - na, -1)); dn_rows = list(range(Y1 + 1, Y1 + 1 + nb))
    for j, x in enumerate(xs):
        up = [y for y in up_rows if g[y, x] < thr]; dn = [y for y in dn_rows if g[y, x] < thr]
        if up: VA[j] = np.median(P[up, x], 0)
        if dn: VB[j] = np.median(P[dn, x], 0)
    VA, VB = smooth(VA, sig), smooth(VB, sig)
    ta, tb = float(np.mean(up_rows)), float(np.mean(dn_rows))
    fill = P.copy(); reg = np.zeros(g.shape, bool)
    yy = np.arange(Y0, Y1 + 1, dtype=np.float32); u = np.clip((yy - ta) / (tb - ta), 0, 1)[:, None]
    for j, x in enumerate(xs):
        va, vb = VA[j], VB[j]
        if np.isnan(va[0]) and np.isnan(vb[0]): continue
        if np.isnan(va[0]): va = vb
        if np.isnan(vb[0]): vb = va
        fill[Y0:Y1 + 1, x] = (1 - u) * va + u * vb; reg[Y0:Y1 + 1, x] = True
    hp = g - cv2.GaussianBlur(g, (0, 0), 1.0)
    ring = cv2.dilate(reg.astype(np.uint8), np.ones((9, 9), np.uint8)).astype(bool) & ~reg
    sd = float(np.clip(1.4826 * np.median(np.abs(hp[ring] - np.median(hp[ring]))) if ring.sum() > 20 else 1.0, 0.3, 2.5))
    nz = cv2.GaussianBlur(rng.normal(0, 1, reg.shape).astype(np.float32), (0, 0), 0.6)
    nz *= sd / max(1e-6, float(np.std(nz))) * 0.7
    fill = fill + nz[..., None] * reg[..., None]
    alpha = np.clip(cv2.GaussianBlur(reg.astype(np.float32), (0, 0), 0.8) * 1.6, 0, 1); alpha[reg] = 1.0
    F = cv2.warpAffine(fill, Mi, (W, H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT)
    A = cv2.warpAffine(alpha, Mi, (W, H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=0)
    out = img.astype(np.float32) * (1 - A[..., None]) + F * A[..., None]
    return np.clip(out + 0.5, 0, 255).astype(np.uint8)


if __name__ == "__main__":
    wd = sys.argv[1]; cfg = klib.load_cfg(wd); B = cfg.get("bandfill", {})
    frames = sorted(int(k) for k in B)
    if len(sys.argv) > 2 and sys.argv[2]: want = set(klib.parse_spec(sys.argv[2])); frames = [i for i in frames if i in want]
    R = json.load(open(os.path.join(wd, "rects.json"))) if os.path.exists(os.path.join(wd, "rects.json")) else {}
    clash = [i for i in frames if any(str(i) in d for d in R.values())]
    if clash: sys.exit(f"frames also in rects.json (exclude them there first): {clash}")
    idx = klib.edits_index(wd)
    for i in frames:
        orig = klib.load(wd, i); specs = B[str(i)]
        img = orig.copy(); rng = np.random.default_rng(5000 + i)
        for s in (specs if isinstance(specs, list) else [specs]): img = clean(img, s, rng)
        diff = np.any(img != orig, axis=2); op, cp = klib.edit_paths(wd, i)
        if not diff.any():
            idx.pop(i, None); continue
        ys, xs = np.nonzero(diff); H, W = diff.shape
        x0 = max(0, xs.min() - 2) & ~1; y0 = max(0, ys.min() - 2) & ~1
        x1 = min(W, (xs.max() + 4) & ~1); y1 = min(H, (ys.max() + 4) & ~1)
        os.makedirs(os.path.dirname(op), exist_ok=True)
        cv2.imwrite(op, orig[y0:y1, x0:x1]); cv2.imwrite(cp, img[y0:y1, x0:x1])
        idx[i] = [int(x0), int(y0), int(x1), int(y1)]
    klib.save_edits_index(wd, idx)
    print("band-cleaned frames:", frames, "| total edited frames in this video:", len(idx))
