"""freeze.py WD a-b:ref [a-b:ref ...]  (rank002 helper, run after rects.py and fill.py)
For a logo on a STATIC graphic overlay. fill.py adds fresh random grain to every frame, which shimmers against an overlay
whose pixels are frozen between keyframes. This rewrites the edits of frames a..b from ONE cleaned reference frame:
    cleaned_i = cleaned_ref + (1 - A) * (original_i - original_ref)
A = fill.py's own blend mask for the reference frame's rects (1 inside rect+margins, feathered edge), rebuilt here from
rects.json with fill.py's geometry. Inside the cleaned area every frame shows exactly the reference's cleaned pixels
(no shimmer, no letter ghost while the encoder settles a newly appeared overlay); outside it the pixels are the frame's
own. Use one range per keyframe interval (GOP) so the cleaned area refreshes when the source does.
The o_/c_ crops it writes are ordinary kit edits: render.py (klib.apply_edit), ba.py, sweep.py and check.py use them
as usual. Run `fill.py WD <reference frames>` right before this script: it consumes the references' fresh fill.py output.
Only for rects without "blur"/"pad" and without letter masks (src interp)."""
import sys, os, json, cv2, numpy as np
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "..", "kit"))
import klib

def alpha_for(r, W, H):
    cx, cy, w, h, a = r
    mx, my = 3 + 0.05 * w, 2.5 + 0.12 * h
    hw, hh = int(np.ceil(w / 2 + mx + 6)), int(np.ceil(h / 2 + my + 14))
    M = cv2.getRotationMatrix2D((cx, cy), a, 1.0); M[0, 2] += hw - cx; M[1, 2] += hh - cy; Mi = cv2.invertAffineTransform(M)
    reg = np.zeros((2 * hh, 2 * hw), np.uint8)
    x0, x1 = int(round(hw - w / 2 - mx)), int(round(hw + w / 2 + mx)); y0, y1 = int(round(hh - h / 2 - my)), int(round(hh + h / 2 + my))
    reg[y0:y1, x0:x1] = 1; reg = reg.astype(bool)
    alpha = np.clip(cv2.GaussianBlur(reg.astype(np.float32), (0, 0), 0.8) * 1.6, 0, 1); alpha[reg] = 1.0
    return cv2.warpAffine(alpha, Mi, (W, H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=0)

wd = sys.argv[1]; cfg = klib.load_cfg(wd); W, H = cfg["W"], cfg["H"]
idx = klib.edits_index(wd); R = json.load(open(os.path.join(wd, "rects.json")))
for spec in sys.argv[2:]:
    rng, ref = spec.split(":"); a, b = map(int, rng.split("-")); ref = int(ref)
    ents = [d[str(ref)] for d in R.values() if str(ref) in d]
    assert all(e["src"] == "interp" for e in ents), f"reference {ref} must be an interpolated (mask-free) frame"
    A = np.zeros((H, W), np.float32)
    for e in ents: A = np.maximum(A, alpha_for(e["r"], W, H))
    x0, y0, x1, y1 = idx[ref]; op, cp = klib.edit_paths(wd, ref)
    O = cv2.imread(op).astype(np.float32); C = cv2.imread(cp).astype(np.float32); Ac = A[y0:y1, x0:x1, None]
    off = np.abs(C - O).max(2) > 0
    assert not (off & (Ac[..., 0] <= 0)).any(), "reference edit changes pixels outside the rebuilt blend mask"
    for i in range(a, b + 1):
        o = klib.load(wd, i)[y0:y1, x0:x1].astype(np.float32)
        cu = C + (1 - Ac) * (o - O)                                   # cleaned picture
        c = np.clip(np.round(cu), 0, 255).astype(np.uint8); o = o.astype(np.uint8)
        op_i, cp_i = klib.edit_paths(wd, i); cv2.imwrite(op_i, o); cv2.imwrite(cp_i, c); idx[i] = [x0, y0, x1, y1]
    print(f"{a}-{b}: frozen to frame {ref}, rect {idx[ref]}")
klib.save_edits_index(wd, idx)
