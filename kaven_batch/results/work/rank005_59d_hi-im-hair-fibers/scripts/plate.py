"""plate.py WD NAME frames ref_frames top_row
Run AFTER fill.py. For a static product whose wordmark has a burned-in caption directly above it (the kit's column fill
would sample the caption): replace the logo rect (kit margins) with the median of the CLEANED reference frames
(same shot, no caption), level-matched to the frame on a ring around the rect, plus matched grain. Rows above
top_row are never touched (the caption and its outline stay original)."""
import sys, os, json, cv2, numpy as np
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../../kit"))
import klib
wd, name = sys.argv[1], sys.argv[2]; frames = klib.parse_spec(sys.argv[3]); refs = klib.parse_spec(sys.argv[4]); top = int(sys.argv[5])
R = json.load(open(os.path.join(wd, "rects.json")))[name]; idx = klib.edits_index(wd)
plate = np.median(np.stack([klib.compose(wd, j, idx)[1].astype(np.float32) for j in refs]), 0)
for i in frames:
    O = klib.load(wd, i); H, W = O.shape[:2]; Of = O.astype(np.float32)
    cx, cy, w, h, a = R[str(i)]["r"]; mx, my = 3 + 0.05 * w, 2.5 + 0.12 * h
    reg = np.zeros((H, W), np.uint8); cv2.fillPoly(reg, [klib.rect_pts([cx, cy, w, h, a], mx, my)], 1)
    ring = (cv2.dilate(reg, np.ones((9, 9), np.uint8)) > 0) & (reg == 0)
    ring[:top + 1] = False
    g = cv2.cvtColor(O, cv2.COLOR_BGR2GRAY); ring &= g < 150
    off = np.median(Of[ring] - plate[ring], 0)
    A = np.clip(cv2.GaussianBlur(reg.astype(np.float32), (0, 0), 0.8) * 1.6, 0, 1); A[reg > 0] = 1.0
    A[:top] = 0
    hp = g.astype(np.float32) - cv2.GaussianBlur(g.astype(np.float32), (0, 0), 1.0)
    sd = float(np.clip(1.4826 * np.median(np.abs(hp[ring] - np.median(hp[ring]))), 0.3, 2.5))
    rng = np.random.default_rng(3000 + i)
    nz = cv2.GaussianBlur(rng.normal(0, 1, (H, W)).astype(np.float32), (0, 0), 0.6); nz *= sd / nz.std() * 0.7
    C = Of * (1 - A[..., None]) + (plate + off + nz[..., None]) * A[..., None]
    C = np.clip(C + 0.5, 0, 255).astype(np.uint8)
    diff = np.any(C != O, axis=2); ys, xs = np.nonzero(diff)
    x0 = max(0, xs.min() - 2) & ~1; y0 = max(0, ys.min() - 2) & ~1; x1 = min(W, (xs.max() + 4) & ~1); y1 = min(H, (ys.max() + 4) & ~1)
    op, cp = klib.edit_paths(wd, i); cv2.imwrite(op, O[y0:y1, x0:x1]); cv2.imwrite(cp, C[y0:y1, x0:x1]); idx[i] = [int(x0), int(y0), int(x1), int(y1)]
    print(i, "offset", off.round(1), "grain", round(sd, 2), idx[i])
klib.save_edits_index(wd, idx)
