P = "M0 30 C-150 -40 -150 -270 0 -330 C150 -270 150 -40 0 30Z"
def icon(bg, cols, blend, glow, sid):
    petals = "".join(f'<path d="{P}" transform="rotate({a})" fill="url(#g{sid}{i})" style="mix-blend-mode:{blend}" opacity="{0.86 if blend == 'normal' else 1}"/>' for i, a in enumerate([0, 90, 180, 270]))
    grads = "".join(f'<linearGradient id="g{sid}{i}" x1="0" y1="0" x2="0" y2="-330" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="{c[0]}"/><stop offset="1" stop-color="{c[1]}"/></linearGradient>' for i, c in enumerate(cols))
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024"><defs>{grads}
<linearGradient id="bg{sid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{bg[0]}"/><stop offset="1" stop-color="{bg[1]}"/></linearGradient>
<filter id="sh{sid}" x="-60%" y="-60%" width="220%" height="220%"><feDropShadow dx="0" dy="14" stdDeviation="22" flood-color="#000" flood-opacity="{glow}"/></filter></defs>
<rect width="1024" height="1024" fill="url(#bg{sid})"/>
<g transform="translate(512 512) rotate(45)" filter="url(#sh{sid})" style="isolation:isolate">{petals}</g>
<circle cx="512" cy="512" r="40" fill="#fff" opacity=".92"/></svg>'''
V = {
 "A": (("#ffffff", "#eef0f5"), [("#ff2d55", "#ff8fa8"), ("#ff9500", "#ffd36b"), ("#34c759", "#a6f0b8"), ("#0a84ff", "#8ecbff")], "normal", .12),
 "B": (("#1c1c2e", "#0b0b14"), [("#ff375f", "#ff9fb4"), ("#ffd60a", "#fff3a0"), ("#30d158", "#b5f5c6"), ("#bf5af2", "#e3b5ff")], "screen", .5),
 "C": (("#fff4ec", "#ffe3d3"), [("#ff6482", "#ffc2cf"), ("#ff9f0a", "#ffe0a3"), ("#64d2ff", "#cdefff"), ("#7d7aff", "#cfcdff")], "normal", .1),
}
for k, (bg, cols, bl, gl) in V.items(): open(f"guli_{k}.svg", "w").write(icon(bg, cols, bl, gl, k))
cells = "".join(f'''<div class=c><img class=big src="guli_{k}.svg"><b>{k}</b><div class=home><img class=sm src="guli_{k}.svg"><span>Guli</span></div></div>''' for k in V)
open("sheet.html", "w").write(f'''<html><body style="margin:0;background:#f2f2f7;font-family:-apple-system,Helvetica,Arial;display:flex;gap:30px;padding:30px">
<style>.c{{text-align:center}}.big{{width:300px;border-radius:22.37%;box-shadow:0 10px 30px #0002}}b{{display:block;font-size:26px;margin:12px}}
.home{{background:linear-gradient(#5b6b8c,#2c3550);border-radius:24px;padding:22px 0 14px}}.sm{{width:62px;border-radius:14px;display:block;margin:0 auto 6px}}.home span{{color:#fff;font-size:13px}}</style>{cells}</body></html>''')
