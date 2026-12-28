"""pin.py WD -> after rects.py: for frames listed in config "pin": {"NAME": [frames]}, use the keyframe rect exactly
(no detector refinement, no letter mask). For frames where the detector latches onto a hand or loses the k ascender."""
import sys, os, json
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../../kit"))
import klib
wd = sys.argv[1]; cfg = klib.load_cfg(wd); p = os.path.join(wd, "rects.json"); R = json.load(open(p))
for name, frames in cfg.get("pin", {}).items():
    for i in klib.parse_spec(",".join(map(str, frames))):
        kf = cfg["keyframes"][name][str(i)]
        R.setdefault(name, {})[str(i)] = dict(r=[float(v) for v in kf], src="kf", mask=None)
    print("pinned", name, len(frames))
json.dump(R, open(p, "w"), indent=0)
