"""handfix2.py WD NAME frames split_dx [dil] [thr]
Run AFTER fill.py for these frames. Hand-overlap frames: left of x = rect_left + split_dx (the k and the hand next to it)
the letters are removed by inpainting a dilated stroke mask from the surrounding pixels (so the hand continues);
right of it the kit's column fill is kept. A 6 px soft seam joins the two."""
import sys, os, json, cv2, numpy as np
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../../kit"))
import klib
wd, name = sys.argv[1], sys.argv[2]; frames = klib.parse_spec(sys.argv[3]); sdx = float(sys.argv[4])
dil = int(sys.argv[5]) if len(sys.argv) > 5 else 11; thr = float(sys.argv[6]) if len(sys.argv) > 6 else 15
R = json.load(open(os.path.join(wd, "rects.json")))[name]; idx = klib.edits_index(wd)
K = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (25, 25))
for i in frames:
    O, Ck = klib.compose(wd, i, idx); H, W = O.shape[:2]
    cx, cy, w, h, a = R[str(i)]["r"]
    g = cv2.cvtColor(O, cv2.COLOR_BGR2GRAY)
    th = g.astype(np.float32) - cv2.morphologyEx(g, cv2.MORPH_OPEN, K).astype(np.float32)
    reg = np.zeros((H, W), np.uint8); cv2.fillPoly(reg, [klib.rect_pts([cx, cy, w, h, a], 2, 4)], 1)
    L = ((th > thr).astype(np.uint8) & reg)
    Ld = cv2.dilate(L, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (dil, dil)))
    inp = cv2.inpaint(O, Ld, 6, cv2.INPAINT_TELEA).astype(np.float32)
    # x coordinate along the text direction
    t = np.deg2rad(a); yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    u = (xx - cx) * np.cos(t) + (yy - cy) * np.sin(t)   # matches patch(): rotation by +a
    us = -w / 2 + sdx
    wl = np.clip((us + 3 - u) / 6, 0, 1)                 # 1 = left part (inpaint), 0 = right part (kit fill)
    left = O.astype(np.float32) * (1 - 0) ; left = inp
    right = Ck.astype(np.float32)
    C = wl[..., None] * left + (1 - wl[..., None]) * right
    # outside the kit's edit box nothing changes on the right; on the left only the inpainted mask changes
    C = np.clip(C + 0.5, 0, 255).astype(np.uint8)
    diff = np.any(C != O, axis=2); ys, xs = np.nonzero(diff)
    x0 = max(0, xs.min() - 2) & ~1; y0 = max(0, ys.min() - 2) & ~1; x1 = min(W, (xs.max() + 4) & ~1); y1 = min(H, (ys.max() + 4) & ~1)
    op, cp = klib.edit_paths(wd, i); cv2.imwrite(op, O[y0:y1, x0:x1]); cv2.imwrite(cp, C[y0:y1, x0:x1]); idx[i] = [int(x0), int(y0), int(x1), int(y1)]
    print(i, "mask px", int(Ld.sum()), idx[i])
klib.save_edits_index(wd, idx)
