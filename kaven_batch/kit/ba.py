"""ba.py WD out frames [scale]   frames = '12,40,95-99'  -> before|after crop pairs around each edited area
(full resolution by default; scale 2 to zoom). This is the main quality check: the bottle must look untouched."""
import sys, os, cv2, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import klib

wd, out = sys.argv[1], sys.argv[2]; frames = klib.parse_spec(sys.argv[3])
scale = float(sys.argv[4]) if len(sys.argv) > 4 else 1.0
idx = klib.edits_index(wd); pairs = []
for i in frames:
    if i not in idx or not klib.have(wd, i): print("skip", i, "(no edit or not dumped)"); continue
    o, c = klib.compose(wd, i, idx); H, W = o.shape[:2]
    x0, y0, x1, y1 = idx[i]; p = int(max(40, 0.5 * max(x1 - x0, y1 - y0)))
    X0, Y0, X1, Y1 = max(0, x0 - p), max(0, y0 - p), min(W, x1 + p), min(H, y1 + p)
    A, B = o[Y0:Y1, X0:X1], c[Y0:Y1, X0:X1]
    if scale != 1:
        A = cv2.resize(A, None, fx=scale, fy=scale, interpolation=cv2.INTER_CUBIC); B = cv2.resize(B, None, fx=scale, fy=scale, interpolation=cv2.INTER_CUBIC)
    pair = np.hstack([klib.label(A, f"#{i} before", 0.45), np.full((A.shape[0], 4, 3), 255, np.uint8), klib.label(B, "after", 0.45)])
    pairs.append(pair)
cols = max(1, min(3, int(1900 // max(1, pairs[0].shape[1])))) if pairs else 1
cv2.imwrite(out, klib.tile(pairs, cols, pad=8)); print(out, len(pairs), "pairs")
