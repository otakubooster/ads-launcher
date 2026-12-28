"""tmpl_track.py WD name seed a b cx,cy,w,h,ang [R] [out.json]
Template-matches the label around a wordmark (seed rect measured by hand) through frames a..b, searching translation,
angle and scale. Prints per-frame rects + NCC score; writes {frame: [cx,cy,w,h,ang]} to out.json (default WD/tt_<name>.json)."""
import sys, os, json, cv2, numpy as np
sys.path.insert(0, os.environ.get("KIT", "kaven_batch/kit"))  # run from the repo root
import klib

wd, name, seed, a, b = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), int(sys.argv[5])
r0 = np.array([float(v) for v in sys.argv[6].split(",")])
R = int(sys.argv[7]) if len(sys.argv) > 7 else 14
outp = sys.argv[8] if len(sys.argv) > 8 else os.path.join(wd, f"tt_{name}.json")
cx0, cy0, w0, h0, a0 = r0
TX, TY = w0 / 2 + 12, h0 / 2 + 13          # template half size (wordmark + cap edge + next text line)

def gray(i):
    return cv2.cvtColor(klib.load(wd, i), cv2.COLOR_BGR2GRAY).astype(np.float32)

def rot_patch(g, cx, cy, ang, s, hw, hh):
    """patch centred on (cx,cy), rotated by ang, scaled by 1/s (so an object s times larger maps to template size)"""
    M = cv2.getRotationMatrix2D((cx, cy), ang, 1.0 / s)
    M[0, 2] += hw - cx; M[1, 2] += hh - cy
    return cv2.warpAffine(g, M, (int(2 * hw), int(2 * hh)), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE), M

T, _ = rot_patch(gray(seed), cx0, cy0, a0, 1.0, TX, TY)
res = {seed: (r0.tolist(), 1.0)}
for direction in (+1, -1):
    cx, cy, ang, s = cx0, cy0, a0, 1.0; vx = vy = 0.0
    rng = range(seed + 1, b + 1) if direction > 0 else range(seed - 1, a - 1, -1)
    for i in rng:
        g = gray(i); px, py = cx + vx, cy + vy
        best = (-2, None)
        for da in np.arange(-3, 3.01, 1.0):
            for ds in (0.95, 1.0, 1.05):
                A, S = ang + da, s * ds
                P, M = rot_patch(g, px, py, A, S, TX + R, TY + R)
                m = cv2.matchTemplate(P, T, cv2.TM_CCOEFF_NORMED)
                _, mv, _, ml = cv2.minMaxLoc(m)
                if mv > best[0]: best = (mv, (A, S, ml, M))
        # refine angle / scale finely around best
        A0, S0 = best[1][0], best[1][1]
        for da in np.arange(-0.75, 0.76, 0.25):
            for ds in (0.98, 1.0, 1.02):
                A, S = A0 + da, S0 * ds
                P, M = rot_patch(g, px, py, A, S, TX + R, TY + R)
                m = cv2.matchTemplate(P, T, cv2.TM_CCOEFF_NORMED)
                _, mv, _, ml = cv2.minMaxLoc(m)
                if mv > best[0]: best = (mv, (A, S, ml, M))
        mv, (A, S, ml, M) = best
        # subpixel peak
        P, M = rot_patch(g, px, py, A, S, TX + R, TY + R)
        m = cv2.matchTemplate(P, T, cv2.TM_CCOEFF_NORMED); x, y = ml; dx = dy = 0.0
        if 0 < x < m.shape[1] - 1:
            l, c, rr = m[y, x - 1], m[y, x], m[y, x + 1]; d = l - 2 * c + rr; dx = 0.5 * (l - rr) / d if d < 0 else 0
        if 0 < y < m.shape[0] - 1:
            u, c, dd = m[y - 1, x], m[y, x], m[y + 1, x]; d = u - 2 * c + dd; dy = 0.5 * (u - dd) / d if d < 0 else 0
        pc = np.array([x + dx + TX, y + dy + TY, 1.0])
        Mi = cv2.invertAffineTransform(M); c = Mi @ pc
        nvx, nvy = c[0] - cx, c[1] - cy
        cx, cy, ang, s = c[0], c[1], A, S; vx, vy = 0.5 * nvx, 0.5 * nvy
        res[i] = ([float(cx), float(cy), float(w0 * s), float(h0 * s), float(ang)], float(mv))
out = {}
for i in sorted(res):
    r, sc = res[i]; out[str(i)] = [round(v, 2) for v in r]
    print(i, [round(v, 1) for v in r], round(sc, 3))
json.dump(out, open(outp, "w"), indent=0)
print("->", outp)
