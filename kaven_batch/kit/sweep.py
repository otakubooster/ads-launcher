"""sweep.py WD out name [a b] [scale]  -> the cleaned result for EVERY frame of one instance, cropped around it.
Look for any letter remnants, edges, smudges or flicker from frame to frame."""
import sys, os, json, cv2, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import klib

wd, out, name = sys.argv[1], sys.argv[2], sys.argv[3]
D = json.load(open(os.path.join(wd, "rects.json")))[name]; ks = sorted(int(k) for k in D)
a = int(sys.argv[4]) if len(sys.argv) > 4 else ks[0]; b = int(sys.argv[5]) if len(sys.argv) > 5 else ks[-1]
scale = float(sys.argv[6]) if len(sys.argv) > 6 else 0.8
idx = klib.edits_index(wd)
mw = max(D[str(k)]["r"][2] for k in ks); mh = max(D[str(k)]["r"][3] for k in ks)
cw, ch = int(mw * 1.6 + 30), int(max(mh * 3.5, mw * 0.7) + 30); ims = []
for i in range(a, b + 1):
    if str(i) not in D or not klib.have(wd, i): continue
    o, c = klib.compose(wd, i, idx); H, W = c.shape[:2]; cx, cy = D[str(i)]["r"][:2]
    x0 = int(np.clip(cx - cw / 2, 0, max(0, W - cw))); y0 = int(np.clip(cy - ch / 2, 0, max(0, H - ch)))
    im = cv2.resize(c[y0:y0 + ch, x0:x0 + cw], None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA if scale < 1 else cv2.INTER_CUBIC)
    ims.append(klib.label(im, f"#{i}", 0.4))
cols = max(1, min(10, int(1900 // max(1, ims[0].shape[1])))) if ims else 1
cv2.imwrite(out, klib.tile(ims, cols)); print(out, len(ims), "frames")
