"""dump.py WD a b   -> saves frames a-3 .. b+3 as WD/frames/f_XXXXXX.png (lossless, exact frame index)
free.py removes them again when a shot is finished"""
import sys, os, cv2
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import klib

wd = sys.argv[1]; cfg = klib.load_cfg(wd); a, b = int(sys.argv[2]), int(sys.argv[3])
a, b = max(0, a - 3), min(cfg["nframes"] - 1, b + 3)
os.makedirs(os.path.join(wd, "frames"), exist_ok=True)
n = 0
for i, raw in klib.decode(cfg, a, b):
    if klib.have(wd, i): continue
    cv2.imwrite(klib.fpath(wd, i), klib.yuv2bgr(raw, cfg["W"], cfg["H"]), [cv2.IMWRITE_PNG_COMPRESSION, 3]); n += 1
fd = os.path.join(wd, "frames"); tot = sum(os.path.getsize(os.path.join(fd, f)) for f in os.listdir(fd))
print(f"dumped {n} new frames ({a}-{b}); frames dir now {len(os.listdir(fd))} files, {tot/1e6:.0f} MB")
