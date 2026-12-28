"""probe.py WD VIDEO  -> creates WD/config.json (size, fps, exact frame count, colour tags)"""
import sys, os, re, subprocess
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import klib

wd, video = sys.argv[1], os.path.abspath(sys.argv[2])
os.makedirs(wd, exist_ok=True)
info = subprocess.run([klib.ffmpeg(), "-hide_banner", "-i", video], capture_output=True, text=True, errors="replace").stderr
vl = next((l for l in info.splitlines() if "Video:" in l), None)
if vl is None: sys.exit("no video stream")
W, H = map(int, re.search(r", (\d{2,5})x(\d{2,5})", vl).groups())
m = re.search(r"([\d.]+) fps", vl) or re.search(r"([\d.]+) tbr", vl)
f = float(m.group(1))
fps = {29.97: "30000/1001", 23.98: "24000/1001", 59.94: "60000/1001", 47.95: "48000/1001"}.get(round(f, 2), str(int(round(f))) if abs(f - round(f)) < 0.01 else str(f))
pm = re.search(r", (yuvj?4\d\dp\w*)(?:\(([^)]*)\))?", vl)
pix = pm.group(1) if pm else "yuv420p"
color = {"range": None, "space": None, "primaries": None, "trc": None}
if pm and pm.group(2):
    for it in [s.strip() for s in pm.group(2).split(",")]:
        if it in ("tv", "pc"): color["range"] = it
        elif "/" in it: color["space"], color["primaries"], color["trc"] = (it.split("/") + [None, None])[:3]
        elif it.startswith("bt") or it.startswith("smpte"): color["space"] = color["primaries"] = color["trc"] = it
dur = re.search(r"Duration: (\d+):(\d+):([\d.]+)", info)
dur = int(dur.group(1)) * 3600 + int(dur.group(2)) * 60 + float(dur.group(3)) if dur else None
audio = any("Audio:" in l for l in info.splitlines())
cfg = {"video": video, "W": W, "H": H, "fps": fps, "pix_fmt": pix, "color": color, "duration": dur, "audio": audio,
       "nframes": None, "instances": {}, "keyframes": {}, "blur": {}, "exclude": {}, "captions": [], "notes": ""}
if W % 2 or H % 2: sys.exit(f"odd frame size {W}x{H} is not supported")
cfg["nframes"] = sum(1 for _ in klib.decode(cfg))
klib.save_cfg(wd, cfg)
print(f"{os.path.basename(video)}: {W}x{H} {fps}fps {cfg['nframes']} frames {dur}s pix={pix} color={color} audio={audio}")
