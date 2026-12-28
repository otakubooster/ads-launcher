"""rects.py WD  -> merges tracker results with manual keyframes into WD/rects.json (the regions fill.py cleans)
config "keyframes": {"A": {"12": [cx, cy, w, h, ang], ...}} override the tracker for those frames (each keyframe is
refined by the detector when it agrees with it). Frames between known rects of an instance are interpolated.
config "exclude": {"A": [frames]} drops frames (e.g. the logo is hidden or out of frame there)."""
import sys, os, json, cv2, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import klib

wd = sys.argv[1]; cfg = klib.load_cfg(wd)
tp = os.path.join(wd, "track.json")
T = json.load(open(tp)) if os.path.exists(tp) else {}
KF = cfg.get("keyframes", {}); EX = {k: set(klib.parse_spec(",".join(map(str, v))) if v else []) for k, v in cfg.get("exclude", {}).items()}
os.makedirs(os.path.join(wd, "fm"), exist_ok=True)
final = {}
for name in set(T) | set(KF):
    if name not in cfg["instances"] and name not in KF: continue
    final[name] = {}
    for k, t in T.get(name, {}).items():
        if k in KF.get(name, {}) or t["status"] != "ok": continue
        final[name][int(k)] = dict(r=t["r"], src="track", mask=os.path.join(wd, "m", f"m_{name}_{int(k):06d}.png"))
    pol = cfg["instances"].get(name, {}).get("polarity", "light")
    for k, r in KF.get(name, {}).items():
        i = int(k); r = np.array(r, float); ent = dict(r=r.tolist(), src="kf", mask=None)
        if klib.have(wd, i):
            d = klib.detect(klib.load(wd, i), r, pol)
            if d is not None:
                nr, m, px = d
                if np.hypot(nr[0] - r[0], nr[1] - r[1]) < 0.25 * r[2] and 0.6 * r[2] < nr[2] < 1.35 * r[2] and nr[3] < 1.6 * r[3] + 3:
                    p = os.path.join(wd, "fm", f"m_{name}_{i:06d}.png"); cv2.imwrite(p, m.astype(np.uint8) * 255)
                    ent = dict(r=nr.tolist(), src="kf+det", mask=p, prior=r.tolist())
        final[name][i] = ent
for name in final:
    ks = sorted(final[name])
    for a, b in zip(ks, ks[1:]):
        for i in range(a + 1, b):
            u = (i - a) / (b - a); r = (1 - u) * np.array(final[name][a]["r"]) + u * np.array(final[name][b]["r"])
            final[name][i] = dict(r=r.tolist(), src="interp", mask=None)
    for i in EX.get(name, ()): final[name].pop(i, None)
    if final[name]:
        print(name, min(final[name]), max(final[name]), len(final[name]),
              {s: sum(1 for v in final[name].values() if v["src"] == s) for s in ("track", "kf", "kf+det", "interp")})
json.dump({n: {str(i): v for i, v in sorted(d.items())} for n, d in final.items()}, open(os.path.join(wd, "rects.json"), "w"), indent=0)
