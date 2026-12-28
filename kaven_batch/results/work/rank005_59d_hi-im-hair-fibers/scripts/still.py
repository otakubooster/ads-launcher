"""Run after fill.py. For a shot whose source is a still image, reuse one cleaned
patch per still segment so the filled area is as still as the source.
usage: still.py WD seg1,seg2,...   e.g. 2509-2519,2520-2639,2640-2643"""
import sys, os, cv2, numpy as np
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../../kit")); import klib
wd = sys.argv[1]; idx = klib.edits_index(wd)
for seg in sys.argv[2].split(","):
    a, b = map(int, seg.split("-")); rep = (a + b) // 2
    o_rep, c_rep = klib.compose(wd, rep, idx)
    delta = c_rep.astype(int) - o_rep.astype(int)
    for f in range(a, b + 1):
        r1, r2 = idx[f], idx[rep]
        x0, y0, x1, y1 = min(r1[0], r2[0]), min(r1[1], r2[1]), max(r1[2], r2[2]), max(r1[3], r2[3])
        o = klib.load(wd, f)
        c = np.clip(o.astype(int) + delta, 0, 255).astype(np.uint8)
        po, pc = klib.edit_paths(wd, f)
        cv2.imwrite(po, o[y0:y1, x0:x1]); cv2.imwrite(pc, c[y0:y1, x0:x1])
        idx[f] = [x0, y0, x1, y1]
    print(seg, "rep", rep)
klib.save_edits_index(wd, idx)
