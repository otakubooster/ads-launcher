"""free.py WD a b  -> deletes dumped frames a..b (edits/ keeps the cleaned crops, so rendering still works)"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import klib
wd, a, b = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); n = 0
for i in range(a, b + 1):
    if klib.have(wd, i): os.remove(klib.fpath(wd, i)); n += 1
print("removed", n, "frames")
