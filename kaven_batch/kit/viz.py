"""viz.py WD out name [a b] [step] [scale]  -> crops around one instance with its rect drawn
(from rects.json if it exists, else track.json): green = tracked, cyan = keyframe/detector, orange = interpolated,
red = tracker miss; the detected letter mask is tinted magenta. Check that every box sits tightly on the letters."""
import sys, os, json, cv2, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import klib

wd, out, name = sys.argv[1], sys.argv[2], sys.argv[3]
rp, tp = os.path.join(wd, "rects.json"), os.path.join(wd, "track.json")
use_rects = os.path.exists(rp) and name in json.load(open(rp))
D = json.load(open(rp if use_rects else tp))[name]
ks = sorted(int(k) for k in D)
a = int(sys.argv[4]) if len(sys.argv) > 4 else ks[0]; b = int(sys.argv[5]) if len(sys.argv) > 5 else ks[-1]
step = int(sys.argv[6]) if len(sys.argv) > 6 else 1; scale = float(sys.argv[7]) if len(sys.argv) > 7 else 1.0
mw = max(D[str(k)]["r"][2] for k in ks); mh = max(D[str(k)]["r"][3] for k in ks)
cw, ch = int(mw * 1.8 + 40), int(max(mh * 4, mw * 0.9) + 40)
col = {"track": (0, 255, 0), "ok": (0, 255, 0), "kf": (255, 255, 0), "kf+det": (255, 255, 0), "interp": (0, 160, 255), "miss": (0, 0, 255)}
ims = []
for i in range(a, b + 1, step):
    if str(i) not in D or not klib.have(wd, i): continue
    e = D[str(i)]; im = klib.load(wd, i).copy(); H, W = im.shape[:2]
    mp = e.get("mask") if use_rects else (os.path.join(wd, "m", f"m_{name}_{i:06d}.png") if e.get("status") == "ok" else None)
    if mp and os.path.exists(mp):
        m = cv2.imread(mp, 0) > 0; im[m] = (0.5 * im[m] + 0.5 * np.array([255, 0, 255])).astype(np.uint8)
    cv2.polylines(im, [klib.rect_pts(e["r"])], True, col.get(e.get("src", e.get("status")), (255, 255, 255)), 1)
    cx, cy = e["r"][0], e["r"][1]
    x0 = int(np.clip(cx - cw / 2, 0, max(0, W - cw))); y0 = int(np.clip(cy - ch / 2, 0, max(0, H - ch)))
    c = cv2.resize(im[y0:y0 + ch, x0:x0 + cw], None, fx=scale, fy=scale, interpolation=cv2.INTER_CUBIC if scale > 1 else cv2.INTER_AREA)
    ims.append(klib.label(c, f"#{i} {e.get('src', e.get('status'))}", 0.4))
cols = max(1, min(8, int(1800 // max(1, ims[0].shape[1])))) if ims else 1
cv2.imwrite(out, klib.tile(ims, cols)); print(out, len(ims), "frames")
