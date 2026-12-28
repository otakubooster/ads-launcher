"""nodet.py WD spec   spec = 'A,B,E:1905-1911'  -> run after rects.py. For the named instances (optionally only the given
frames), undoes the detector refinement of keyframes (kf+det -> the keyframe rect exactly as written in config.json, no
letter mask). Used where the detector merges the wordmark with the 'DENSITY CREAM' line right under it (that line would
otherwise be erased with it)."""
import sys, os, json
sys.path.insert(0, os.environ.get("KIT", "kaven_batch/kit"))  # run from the repo root
import klib
wd, spec = sys.argv[1], sys.argv[2]
p = os.path.join(wd, "rects.json"); R = json.load(open(p)); n = 0
items = []
for tok in spec.split(","):
    if ":" in tok: name, fr = tok.split(":", 1); items.append((name, set(klib.parse_spec(fr.replace("+", ",")))))
    else: items.append((tok, None))
for name, frames in items:
    for k, e in R.get(name, {}).items():
        if frames is not None and int(k) not in frames: continue
        if e.get("src") == "kf+det":
            R[name][k] = dict(r=e["prior"], src="kf", mask=None); n += 1
json.dump(R, open(p, "w"), indent=0)
print("reverted", n, "detector-refined keyframes:", spec)
