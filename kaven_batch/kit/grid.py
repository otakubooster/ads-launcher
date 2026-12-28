"""grid.py WD out scale x,y,w,h i1 i2 ...  -> zoomed crops with a coordinate grid (lines every 50 px, plus every 10 px when zoomed 1.6x or more,
labels every 50 px, in full-res frame coords). Use it to read off rect centres, sizes and angles."""
import sys, os, cv2, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import klib

wd, out, scale = sys.argv[1], sys.argv[2], float(sys.argv[3])
x, y, w, h = map(int, sys.argv[4].split(",")); idxs = [int(v) for v in sys.argv[5:]]
ims = []
for i in idxs:
    im = klib.load(wd, i)[y:y + h, x:x + w]
    im = cv2.resize(im, None, fx=scale, fy=scale, interpolation=cv2.INTER_CUBIC)
    ov = im.copy(); minor = 10 * scale >= 16
    for gx in range((x // 10 + 1) * 10, x + w, 10):
        X = int((gx - x) * scale); major = gx % 50 == 0
        if major or minor: cv2.line(ov, (X, 0), (X, im.shape[0]), (0, 200, 255) if major else (0, 160, 0), 1)
    for gy in range((y // 10 + 1) * 10, y + h, 10):
        Y = int((gy - y) * scale); major = gy % 50 == 0
        if major or minor: cv2.line(ov, (0, Y), (im.shape[1], Y), (0, 200, 255) if major else (0, 160, 0), 1)
    im = cv2.addWeighted(ov, 0.45, im, 0.55, 0)
    for gx in range((x // 50 + 1) * 50, x + w, 50):
        cv2.putText(im, str(gx), (int((gx - x) * scale) + 2, 12), cv2.FONT_HERSHEY_SIMPLEX, 0.4, (0, 255, 255), 1)
    for gy in range((y // 50 + 1) * 50, y + h, 50):
        cv2.putText(im, str(gy), (2, int((gy - y) * scale) - 2), cv2.FONT_HERSHEY_SIMPLEX, 0.4, (0, 255, 255), 1)
    cv2.putText(im, f"#{i}", (im.shape[1] - 60, im.shape[0] - 8), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (0, 255, 255), 2)
    ims.append(im)
cols = max(1, min(4, int(1800 // ims[0].shape[1])))
cv2.imwrite(out, klib.tile(ims, cols)); print(out)
