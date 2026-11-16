"""Index of everything tools/steal.py took from pro edits: edits/kadr/lib/INDEX.md (best moves by kind, cut-type mix)."""
import json, os, glob
LIB = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "edits", "kadr", "lib")
rows = []; mix = {}
for f in sorted(glob.glob(os.path.join(LIB, "*", "lib.json"))):
    name = os.path.basename(os.path.dirname(f)); L = json.load(open(f)); mix[name] = {}
    for s in L["shots"]:
        mix[name][s["cut_in"]] = mix[name].get(s["cut_in"], 0) + 1
        dur = s["end"] - s["start"]
        if dur < .25 or dur > 4 or s["sharp"] < .3 or s["zoom"] > 3: continue   # skip flashes, blur-only bits and long drifting tracks
        rows.append(dict(s, lib=name, dur=round(dur, 2), cam=f"lib/{name}/cam_{s['n']}.json"))
def top(key, cond, n=8):
    return sorted([r for r in rows if cond(r)], key=key, reverse=True)[:n]
sec = [("Punch / push-in (zoom grows)", top(lambda r: r["zoom"], lambda r: r["zoom"] > 1.12 and r["shake"] < .06)),
       ("Spin / rotation", top(lambda r: r["rot_range"], lambda r: r["rot_range"] > 4 and r["shake"] < .06)),
       ("Hard shake (drops, hits)", top(lambda r: r["shake"], lambda r: .02 < r["shake"] < .08 and r["dur"] < 1.5)),
       ("Soft shake (handheld feel)", top(lambda r: -abs(r["shake"] - .012), lambda r: .006 < r["shake"] < .02 and r["dur"] > 1)),
       ("Flash hits inside a shot", top(lambda r: r["flashes"], lambda r: r["flashes"] > 0))]
L = ["# Library of pro mechanics (taken by tools/steal.py; motion and timing only)", "",
     "Use a move in KADR: `cam=<path>[,all|move|shake][,gain]`, its flashes: `flashcurve=<path>`. A whole reference",
     "timeline: `lib/<name>/recipe.kadr` (placeholder clips S1, S2...).", "", "## Cut-type mix per reference", "",
     "| reference | " + " | ".join(["cut", "zoomblur", "smear-h", "smear-v", "flash", "black"]) + " |", "|---|---|---|---|---|---|---|"]
for k, m in mix.items(): L.append(f"| {k} | " + " | ".join(str(m.get(x, 0)) for x in ["cut", "zoomblur", "smear-h", "smear-v", "flash", "black"]) + " |")
for title, rs in sec:
    L += ["", f"## {title}", "", "| move | from | dur s | zoom | rot ° | shake % |", "|---|---|---|---|---|---|"]
    for r in rs: L.append(f"| `{r['cam']}` | {r['lib']} {r['start']:.1f}s | {r['dur']} | x{r['zoom']} | {r['rot_range']} | {r['shake'] * 100:.1f} |")
open(os.path.join(LIB, "INDEX.md"), "w").write("\n".join(L) + "\n"); print("\n".join(L[:40]))
