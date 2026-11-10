import sys
FD,F=sys.argv[1],sys.argv[2]
def ff(name,pkg,w):
    p=f"{FD}/fontsource-{pkg}-5.3.0/package/files/{pkg}"
    return f"@font-face{{font-family:'{name}';font-weight:{w};src:url(file://{p}-cyrillic-{w}-normal.woff2)}}@font-face{{font-family:'{name}';font-weight:{w};src:url(file://{p}-latin-{w}-normal.woff2);unicode-range:U+0000-00FF}}"
fonts=ff('Unb','unbounded',900)+ff('Russo','russo-one',400)+ff('Osw','oswald',700)
rows=[('g_laugh.jpg','Убил отца-одиночку','t_race.jpg','Работал без выходных, чтобы прокормить сына'),
('g_purple.jpg','Избил человека без проклятой энергии','t_fight.jpg','Доказал, что можно стать сильнейшим без магии'),
('g_megumi.jpg','Забрал ребёнка у семьи','t_die.jpg','Последние слова — о сыне')]
cells=''
for a,ta,b,tb in rows:
    cells+=f'<div class="cell g"><div class="ph"><img src="file://{F}/{a}"></div><div class="t">{ta}</div></div>'
    cells+=f'<div class="cell r"><div class="ph"><img src="file://{F}/{b}"></div><div class="t">{tb}</div></div>'
html=f'''<!doctype html><html><head><meta charset="utf-8"><style>{fonts}
*{{margin:0;box-sizing:border-box}}
body{{width:1080px;height:1920px;background:#07070a;overflow:hidden;position:relative;font-family:Osw}}
.bg{{position:absolute;inset:0;background:radial-gradient(ellipse 70% 40% at 50% 8%,rgba(255,31,61,.35),transparent 70%),radial-gradient(ellipse 60% 30% at 50% 100%,rgba(255,31,61,.25),transparent 70%)}}
.strip{{position:absolute;height:26px;background:#ff1f3d;transform:rotate(-8deg);box-shadow:0 0 30px #ff1f3d;opacity:.9}}
.title{{position:absolute;top:120px;left:0;right:0;text-align:center;font:900 92px/1.02 Unb;letter-spacing:-1px;
 background:linear-gradient(180deg,#fff 0%,#d9dde3 38%,#6b7078 50%,#f4f6f8 62%,#9aa0a8 100%);-webkit-background-clip:text;color:transparent;
 filter:drop-shadow(0 2px 0 #555) drop-shadow(0 4px 0 #3a3a3a) drop-shadow(0 6px 0 #222) drop-shadow(0 8px 0 #111) drop-shadow(0 0 22px rgba(255,31,61,.7))}}
.title b{{background:linear-gradient(180deg,#ff8a9a 0%,#ff1f3d 45%,#8a0016 52%,#ff3b55 70%,#b0001c 100%);-webkit-background-clip:text;color:transparent}}
.names{{position:absolute;top:350px;left:30px;right:30px;display:flex;justify-content:space-between;align-items:center}}
.n{{width:470px;text-align:center;font:400 78px Russo;letter-spacing:3px;color:#fff;text-shadow:0 3px 0 #444,0 6px 0 #222,0 0 18px rgba(255,255,255,.35)}}
.n.r{{color:#ff1f3d;text-shadow:0 3px 0 #8a0016,0 6px 0 #4a000b,0 0 26px rgba(255,31,61,.9)}}
.vs{{position:absolute;left:50%;top:333px;transform:translateX(-50%) rotate(-8deg);font:900 60px Unb;color:#fff;background:#ff1f3d;padding:4px 18px;box-shadow:0 0 40px #ff1f3d;z-index:3}}
.grid{{position:absolute;top:470px;left:30px;right:30px;display:grid;grid-template-columns:1fr 1fr;gap:26px 22px}}
.ph{{height:300px;overflow:hidden;border-radius:6px;position:relative}}
.ph img{{width:100%;height:100%;object-fit:cover}}
.g .ph{{border:3px solid #e8e8e8;box-shadow:0 0 18px rgba(255,255,255,.25)}}
.g .ph img{{filter:grayscale(1) contrast(1.25) brightness(.95)}}
.r .ph{{border:3px solid #ff1f3d;box-shadow:0 0 28px rgba(255,31,61,.8)}}
.r .ph img{{filter:saturate(1.15) contrast(1.08)}}
.ph:after{{content:"";position:absolute;inset:0;background:repeating-linear-gradient(0deg,rgba(0,0,0,.08) 0 2px,transparent 2px 4px)}}
.t{{margin-top:12px;text-align:center;font:700 38px/1.15 Osw;text-transform:uppercase;color:#fff;letter-spacing:.5px}}
.r .t{{color:#fff;text-shadow:0 0 14px rgba(255,31,61,.8)}}
.brand{{position:absolute;bottom:70px;left:0;right:0;text-align:center;font:900 44px Unb;letter-spacing:10px;color:#ff1f3d;text-shadow:0 0 24px #ff1f3d}}
.grain{{position:absolute;inset:0;opacity:.09;background-image:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='200' height='200'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9'/></filter><rect width='200' height='200' filter='url(%23n)'/></svg>")}}
</style></head><body><div class="bg"></div>
<div class="strip" style="width:420px;left:-60px;top:300px"></div><div class="strip" style="width:360px;right:-60px;top:1720px"></div>
<div class="title">КТО ЗДЕСЬ<br><b>ЗЛОДЕЙ?</b></div>
<div class="names"><div class="n">ГОДЖО</div><div class="n r">ТОДЖИ</div></div><div class="vs">VS</div>
<div class="grid">{cells}</div><div class="brand">ERAJ EDITZ</div><div class="grain"></div></body></html>'''
open('cover.html','w').write(html)
