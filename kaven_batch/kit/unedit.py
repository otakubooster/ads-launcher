"""unedit.py WD frames  -> drops the edits of those frames (they render as the untouched original)"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import klib
wd = sys.argv[1]; idx = klib.edits_index(wd); n = 0
for i in klib.parse_spec(sys.argv[2]):
    if i in idx:
        idx.pop(i); n += 1
        for p in klib.edit_paths(wd, i):
            if os.path.exists(p): os.remove(p)
klib.save_edits_index(wd, idx); print("removed", n, "edits; edited frames left:", len(idx))
