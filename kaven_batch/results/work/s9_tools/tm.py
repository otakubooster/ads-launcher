"""tm.py WD NAME REF_FRAME FRAMES [radius] [margin]
Template-match the wordmark of REF_FRAME (rect from rects.json or track.json, else config keyframe) into FRAMES,
searching +-radius px around the previous match, scales 0.92..1.08. Prints keyframe JSON lines with NCC score."""
import sys, os, json, cv2, numpy as np
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..', 'kit')); import klib
wd, name, ref = sys.argv[1], sys.argv[2], int(sys.argv[3]); frames = klib.parse_spec(sys.argv[4])
rad = int(sys.argv[5]) if len(sys.argv) > 5 else 25; mg = int(sys.argv[6]) if len(sys.argv) > 6 else 4
T = json.load(open(os.path.join(wd, 'track.json')))[name]
r = np.array(T[str(ref)]['r'], float)
if len(sys.argv) > 7: r = np.array(json.loads(sys.argv[7]), float)
cx, cy, w, h, a = r
img = klib.load(wd, ref)
P, M, Mi = klib.patch(img, cx, cy, a, w / 2 + mg, h / 2 + mg)
tg = cv2.cvtColor(P, cv2.COLOR_BGR2GRAY).astype(np.float32)
mask = None
out = {}
prev = (cx, cy)
order = frames if (not frames or frames[0] >= ref) else frames[::-1]
for i in order:
    im = cv2.cvtColor(klib.load(wd, i), cv2.COLOR_BGR2GRAY).astype(np.float32)
    best = (-2, None)
    for s in np.arange(0.92, 1.081, 0.02):
        t = cv2.resize(tg, None, fx=s, fy=s, interpolation=cv2.INTER_LINEAR)
        # rotate image around prev so that text is horizontal (angle a)
        M2 = cv2.getRotationMatrix2D(prev, a, 1.0)
        R = cv2.warpAffine(im, M2, (im.shape[1], im.shape[0]), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
        x0 = int(prev[0] - t.shape[1] / 2 - rad); y0 = int(prev[1] - t.shape[0] / 2 - rad)
        x0 = max(0, x0); y0 = max(0, y0)
        S = R[y0:y0 + t.shape[0] + 2 * rad, x0:x0 + t.shape[1] + 2 * rad]
        if S.shape[0] < t.shape[0] or S.shape[1] < t.shape[1]: continue
        res = cv2.matchTemplate(S, t, cv2.TM_CCOEFF_NORMED)
        _, mv, _, ml = cv2.minMaxLoc(res)
        if mv > best[0]:
            px = x0 + ml[0] + t.shape[1] / 2; py = y0 + ml[1] + t.shape[0] / 2
            Mi2 = cv2.invertAffineTransform(M2); q = Mi2 @ np.array([px, py, 1.0])
            best = (mv, (q[0], q[1], s))
    mv, (qx, qy, s) = best
    prev = (qx, qy)
    out[i] = [round(qx, 1), round(qy, 1), round(w * s, 1), round(h * s, 1), round(a, 1)]
    print(i, f"{mv:.3f}", out[i])
print(json.dumps({str(k): out[k] for k in sorted(out)}))
