"""track.py WD [name,name]  -> tracks each wordmark instance of config.json forward and backward from its seed.
config "instances": {"A": {"a": first, "b": last, "seed": frame, "r": [cx, cy, w, h, ang], "polarity": "light"|"dark"}}
r = rect around the letters at the seed frame (full-res coords); ang = baseline tilt in degrees, +ve = text descends to the right.
writes WD/track.json (per frame rect + ok/miss) and WD/m/ letter masks. Prints one char per frame: . ok  x miss"""
import sys, os, json, cv2, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import klib

wd = sys.argv[1]; cfg = klib.load_cfg(wd); INST = cfg["instances"]
if len(sys.argv) > 2: INST = {k: v for k, v in INST.items() if k in sys.argv[2].split(",")}
os.makedirs(os.path.join(wd, "m"), exist_ok=True)
res = {}
for name, I in INST.items():
    pol = I.get("polarity", "light"); out = {}
    for direction in (+1, -1):
        if direction > 0:
            r = np.array(I["r"], float); v = np.zeros(5); ref = None; rng = range(I["seed"], I["b"] + 1)
        else:
            r = np.array(out[I["seed"]]["r"], float); v = np.zeros(5); ref = out[I["seed"]]["px"] or None; rng = range(I["seed"] - 1, I["a"] - 1, -1)
        for i in rng:
            pred = r + 0.6 * v
            d = klib.detect(klib.load(wd, i), pred, pol)
            ok = d is not None and (ref is None or d[2] >= 0.35 * ref) and d[0][2] > 0.45 * r[2] and d[0][3] < 1.6 * r[3] + 4 \
                 and np.hypot(d[0][0] - pred[0], d[0][1] - pred[1]) < 0.5 * r[2] + 6
            if not ok:
                out[i] = dict(r=pred.tolist(), px=0 if d is None else d[2], status="miss"); v *= 0.5; r = pred; continue
            nr, m, px = d
            if ref is None: ref = px
            if i != I["seed"]: nr[2:4] = 0.6 * nr[2:4] + 0.4 * r[2:4]
            v = nr - r; v[2:] = 0; r = nr; ref = 0.8 * ref + 0.2 * px
            out[i] = dict(r=r.tolist(), px=px, status="ok")
            cv2.imwrite(os.path.join(wd, "m", f"m_{name}_{i:06d}.png"), m.astype(np.uint8) * 255)
    res[name] = {int(k): out[k] for k in sorted(out)}
    s = "".join("." if res[name][k]["status"] == "ok" else "x" for k in sorted(res[name]))
    print(f"{name} {I['a']}-{I['b']}: {s}")
p = os.path.join(wd, "track.json")
old = json.load(open(p)) if os.path.exists(p) else {}
old.update({n: {str(k): v for k, v in d.items()} for n, d in res.items()})
json.dump(old, open(p, "w"), indent=0)
