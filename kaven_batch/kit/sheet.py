"""sheet.py WD out a b [step] [scale] [x,y,w,h] [after]
contact sheet of dumped frames a..b (every step-th), optionally cropped to x,y,w,h (full-res coords).
add the word 'after' as the last argument to show the cleaned frames instead of the originals."""
import sys, os, cv2
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import klib

args = sys.argv[1:]; after = args[-1] == "after"
if after: args = args[:-1]
wd, out, a, b = args[0], args[1], int(args[2]), int(args[3])
step = int(args[4]) if len(args) > 4 else 1
scale = float(args[5]) if len(args) > 5 else 0.35
crop = list(map(int, args[6].split(","))) if len(args) > 6 else None
idx = klib.edits_index(wd); ims = []
for i in range(a, b + 1, step):
    if not klib.have(wd, i): continue
    o, c = klib.compose(wd, i, idx); im = c if after else o
    if crop: x, y, w, h = crop; im = im[y:y + h, x:x + w]
    im = cv2.resize(im, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA if scale < 1 else cv2.INTER_CUBIC)
    ims.append(klib.label(im, f"#{i}" + (" E" if i in idx else ""), 0.45))
cols = max(1, min(8, int(1800 // max(1, ims[0].shape[1])))) if ims else 1
cv2.imwrite(out, klib.tile(ims, cols)); print(out, len(ims), "frames")
