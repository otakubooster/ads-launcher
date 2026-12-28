"""overview.py WD [step] [thumb_width]  -> WD/sheets/ov_XX.jpg contact sheets of the whole video (straight from the file)
default step = half a second; each thumb is labelled with its frame index and time"""
import sys, os, cv2
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import klib

wd = sys.argv[1]; cfg = klib.load_cfg(wd)
step = int(sys.argv[2]) if len(sys.argv) > 2 else max(1, round(klib.fps_float(cfg["fps"]) / 2))
tw = int(sys.argv[3]) if len(sys.argv) > 3 else 240
os.makedirs(os.path.join(wd, "sheets"), exist_ok=True)
W, H = cfg["W"], cfg["H"]; th = int(round(H * tw / W))
thumbs, first, k = [], None, 0
def flush():
    global thumbs, first, k
    if not thumbs: return
    p = os.path.join(wd, "sheets", f"ov_{k:02d}.jpg")
    cv2.imwrite(p, klib.tile(thumbs, 6), [cv2.IMWRITE_JPEG_QUALITY, 90])
    print(p, f"frames {first}-{last}"); thumbs, first, k = [], None, k + 1
for i, b in klib.decode(cfg):
    if i % step: continue
    t = cv2.resize(klib.yuv2bgr(b, W, H), (tw, th), interpolation=cv2.INTER_AREA)
    thumbs.append(klib.label(t, f"#{i} {klib.tstr(i, cfg['fps'])}", 0.45)); last = i
    if first is None: first = i
    if len(thumbs) == 24: flush()
flush()
