"""kfrevert.py WD [tol_px]  -> after rects.py: keyframes whose detector refinement moved/grew the rect too far
(captions or water merged into the detection) go back to the measured keyframe rect, without the detector mask."""
import sys, json, os, numpy as np
wd = sys.argv[1]; tol = float(sys.argv[2]) if len(sys.argv) > 2 else 2.5
p = os.path.join(wd, 'rects.json'); R = json.load(open(p)); n = 0
for name, d in R.items():
    for k, e in d.items():
        if e.get('src') == 'kf+det':
            a, b = np.array(e['r']), np.array(e['prior'])
            if np.hypot(*(a[:2] - b[:2])) > tol or a[2] > 1.12 * b[2] or a[3] > 1.4 * b[3]:
                d[k] = dict(r=b.tolist(), src='kf', mask=None); n += 1
json.dump(R, open(p, 'w'), indent=0); print('reverted', n, 'keyframe refinements')
