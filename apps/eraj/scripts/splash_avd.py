"""Builds the native Android launch animation of Eframe in the approved brand pose C4 (owner, 2026-11-27).

History: 0.10.1 web splash (black pause, 3-4x less smooth) -> 0.10.2 inside the Android 12+ system splash (tiny, not smooth
on HyperOS) -> 0.10.3 big in-app overlay (too big) -> 0.10.4 deferred WebView (crashed) -> 0.10.5 overlay at the 0.10.1 size.
0.11.0: C4 pose, lighter animation for weak phones (the word fades and rises instead of tracing its outlines, the star
glow is three flat circles instead of a gradient) and a separate native SplashActivity that plays it while the WebView
warms up (see SplashActivity.java).

Writes:
  android/app/src/main/res/drawable/logo_draw.xml    animated logo (hidden at start, draws in), cropped to its bounds
  android/app/src/main/res/drawable/logo_static.xml  the finished logo, same size (MainActivity holds it until home is ready)
  ../../out/splash_preview.html (with --preview)      SVG twin with the same timeline, for a preview video
Run: python3 scripts/splash_avd.py [--preview]
"""
import math, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RES = os.path.join(ROOT, "android/app/src/main/res")
WHITE, GOLD = "#F5F6F8", "#FFC83D"

# Figure C4 in source units (brand/eframe/wizard/variants.py, before its icon scale 1.18)
STROKE = 22
LEGS = ["M200 300 L184 368 L170 426 L188 434", "M200 300 L226 366 L244 430 L264 432"]
TORSO = ["M200 300 L211 186"]
ARMS = ["M207 224 L172 252 L150 284", "M207 224 L252 238 L282 202"]   # free arm back, casting arm
HAND = (282, 202)
HEAD = (212, 177, 31)
ICON_S = 1.18
STAR = (210 + (412 - 196) / ICON_S, 445 + (106 - 468) / ICON_S)     # icon (412,106) -> source
STAR_R = 46 / ICON_S
GLOW = [(1.7, 0.07), (1.3, 0.10), (0.95, 0.16)]                    # flat glow circles: radius x R, alpha


def star_path(cx, cy, R, r, n=8):
    pts = []
    for i in range(n * 2):
        rr = (R if i % 4 == 0 else R * .62) if i % 2 == 0 else r
        a = math.radians(-90 + i * 180 / n)
        pts.append(f"{cx + rr * math.cos(a):.1f} {cy + rr * math.sin(a):.1f}")
    return "M" + " L".join(pts) + "Z"


def wand_ends():
    dx, dy = STAR[0] - HAND[0], STAR[1] - HAND[1]
    d = math.hypot(dx, dy); ux, uy = dx / d, dy / d
    L = min(118 / ICON_S, d - STAR_R * .75)
    a = (HAND[0] - ux * 10 / ICON_S, HAND[1] - uy * 10 / ICON_S)
    return a, (HAND[0] + ux * L, HAND[1] + uy * L)


WAND = wand_ends()
WAND_W = 10 / ICON_S
STAR_BIG = star_path(*STAR, STAR_R, STAR_R * .22)
STAR_CORE = star_path(*STAR, STAR_R * .41, STAR_R * .11)

GLYPHS = re.findall(r'class="wz-g" pathLength="1" d="([^"]+)"', open(os.path.join(ROOT, "www/index.html")).read())
assert len(GLYPHS) == 6, "Eframe outlines not found in index.html"
WORD_TOP, WORD_BOT = -74.0, 2.0   # glyph box (x 4..361)

# Size as the 0.10.1 splash (owner's choice): figure 0.344 dp per source unit, word 0.408 dp per glyph unit, 51.6 dp gap.
DP_FIG, DP_WORD, DP_GAP = 220 / 512 * 0.8, 150 / 368, 51.6
SF = 0.66
SW, GAP = SF * DP_WORD / DP_FIG, SF * DP_GAP / DP_FIG
DP_PER_UNIT = DP_FIG / SF
GR = STAR_R * GLOW[0][0]
FIG_X0, FIG_X1 = 150 - STROKE / 2, STAR[0] + GR
FIG_Y0, FIG_Y1 = min(HEAD[1] - HEAD[2], STAR[1] - GR), 445
C = 320
fig_h, word_h = (FIG_Y1 - FIG_Y0) * SF, (WORD_BOT - WORD_TOP) * SW
top = C - (fig_h + GAP + word_h) / 2
FIG_TX = C - (FIG_X0 + FIG_X1) / 2 * SF
FIG_TY = top - FIG_Y0 * SF
WORD_TX = C - (4 + 361) / 2 * SW
WORD_TY = top + fig_h + GAP - WORD_TOP * SW
RISE = 22   # glyph units each letter rises while it fades in

# Timeline in ms, stretched by K
K = 1.6
DEC, OVER, LIN = "decel", "over", "lin"
T = {"legs": (40, 260, DEC), "torso": (230, 160, DEC), "arms": (350, 180, DEC), "head": (400, 200, OVER),
     "wand": (520, 190, DEC), "star": (700, 270, OVER), "star_a": (700, 90, LIN)}
T = {k: (round(a * K), round(d * K), e) for k, (a, d, e) in T.items()}
def glyph_t(i): return (round((300 + i * 60) * K), round(300 * K), DEC)
DRAWN = round(1000 * K)
HOLD = 700           # owner: the finished logo stays 0.7 s as the last part of the animation itself (1 s felt long)
TOTAL = DRAWN + HOLD


def bounds():
    far = [(FIG_TX + x * SF, FIG_TY + y * SF) for x in (FIG_X0, FIG_X1) for y in (FIG_Y0, FIG_Y1)]
    far += [(WORD_TX + x * SW, WORD_TY + y * SW) for x in (4, 361) for y in (WORD_TOP, WORD_BOT + RISE)]
    m = 6
    xs, ys = [x for x, _ in far], [y for _, y in far]
    return min(xs) - m, min(ys) - m, max(xs) - min(xs) + 2 * m, max(ys) - min(ys) + 2 * m


def circle_path(cx, cy, r):
    return f"M{cx - r:.1f} {cy:.1f} A{r:.1f} {r:.1f} 0 1 1 {cx + r:.1f} {cy:.1f} A{r:.1f} {r:.1f} 0 1 1 {cx - r:.1f} {cy:.1f}Z"


INTERP = {DEC: "@android:interpolator/decelerate_cubic", OVER: "@android:anim/overshoot_interpolator", LIN: "@android:anim/linear_interpolator"}


def vector(animated):
    """VectorDrawable. animated=True: everything starts hidden (the animator reveals it)."""
    h = animated
    trim = ' android:trimPathEnd="0"' if h else ""
    hide = "0" if h else "1"
    o = [f'<group android:translateX="{FIG_TX:.2f}" android:translateY="{FIG_TY:.2f}" android:scaleX="{SF}" android:scaleY="{SF}">']
    gx, gy = STAR
    o.append(f'<group android:name="star" android:pivotX="{gx:.1f}" android:pivotY="{gy:.1f}" android:scaleX="{hide}" android:scaleY="{hide}">')
    for i, (k, a) in enumerate(GLOW):
        o.append(f'<path android:name="glow{i}" android:pathData="{circle_path(gx, gy, STAR_R * k)}" android:fillColor="#FFB703" android:fillAlpha="{0 if h else a}"/>')
    o.append(f'<path android:name="star_big" android:pathData="{STAR_BIG}" android:fillColor="{GOLD}" android:fillAlpha="{hide}"/>')
    o.append(f'<path android:name="star_core" android:pathData="{STAR_CORE}" android:fillColor="#FFF4D1" android:fillAlpha="{hide}"/>')
    o.append('</group>')
    (x0, y0), (x1, y1) = WAND
    o.append(f'<path android:name="wand" android:pathData="M{x0:.1f} {y0:.1f} L{x1:.1f} {y1:.1f}" android:strokeWidth="{WAND_W:.1f}" android:strokeLineCap="round"{trim}>'
             f'<aapt:attr name="android:strokeColor"><gradient android:type="linear" android:startX="{x0:.1f}" android:startY="{y0:.1f}" android:endX="{x1:.1f}" android:endY="{y1:.1f}">'
             '<item android:offset="0" android:color="#FFB8913A"/><item android:offset="0.55" android:color="#FFF2D58A"/><item android:offset="1" android:color="#FFFFF4D1"/>'
             '</gradient></aapt:attr></path>')
    for name, paths in (("legs", LEGS), ("torso", TORSO), ("arms", ARMS)):
        for i, d in enumerate(paths):
            o.append(f'<path android:name="{name}{i}" android:pathData="{d}" android:strokeColor="{WHITE}" android:strokeWidth="{STROKE}" '
                     f'android:strokeLineCap="round" android:strokeLineJoin="round"{trim}/>')
    hx, hy, hr = HEAD
    o.append(f'<group android:name="head" android:pivotX="{hx}" android:pivotY="{hy}" android:scaleX="{hide}" android:scaleY="{hide}">'
             f'<path android:pathData="{circle_path(hx, hy, hr)}" android:fillColor="{WHITE}"/></group>')
    o.append('</group>')
    o.append(f'<group android:translateX="{WORD_TX:.2f}" android:translateY="{WORD_TY:.2f}" android:scaleX="{SW:.4f}" android:scaleY="{SW:.4f}">')
    for i, d in enumerate(GLYPHS):
        o.append(f'<group android:name="wg{i}" android:translateY="{RISE if h else 0}"><path android:name="gf{i}" android:pathData="{d}" '
                 f'android:fillColor="{WHITE}" android:fillAlpha="{hide}"/></group>')
    o.append('</group>')
    o.append('<path android:name="pause" android:pathData="M0 0h1v1h-1Z" android:fillColor="#00000000" android:fillAlpha="0"/>')
    return ('<vector xmlns:android="http://schemas.android.com/apk/res/android" xmlns:aapt="http://schemas.android.com/aapt" '
            f'android:width="{VB[2] * DP_PER_UNIT:.1f}dp" android:height="{VB[3] * DP_PER_UNIT:.1f}dp" android:viewportWidth="{VB[2]:.1f}" android:viewportHeight="{VB[3]:.1f}">\n  '
            f'<group android:translateX="{-VB[0]:.2f}" android:translateY="{-VB[1]:.2f}">\n  ' + "\n  ".join(o) + "\n  </group>\n</vector>")


def anim(prop, start, dur, interp, frm=0, to=1):
    return (f'<objectAnimator android:propertyName="{prop}" android:startOffset="{start}" android:duration="{dur}" '
            f'android:valueFrom="{frm}" android:valueTo="{to}" android:valueType="floatType" android:interpolator="{INTERP[interp]}"/>')


def target(name, *anims):
    body = anims[0] if len(anims) == 1 else "<set>" + "".join(anims) + "</set>"
    return f'<target android:name="{name}"><aapt:attr name="android:animation">{body}</aapt:attr></target>'


def avd():
    t = []
    for name, n in (("legs", 2), ("torso", 1), ("arms", 2)):
        for i in range(n):
            t.append(target(f"{name}{i}", anim("trimPathEnd", *T[name])))
    t.append(target("head", anim("scaleX", *T["head"]), anim("scaleY", *T["head"])))
    t.append(target("wand", anim("trimPathEnd", *T["wand"])))
    t.append(target("star", anim("scaleX", *T["star"]), anim("scaleY", *T["star"])))
    for i, (_, a) in enumerate(GLOW):
        t.append(target(f"glow{i}", anim("fillAlpha", *T["star_a"], 0, a)))
    for p in ("star_big", "star_core"):
        t.append(target(p, anim("fillAlpha", *T["star_a"])))
    for i in range(len(GLYPHS)):
        g = glyph_t(i)
        t.append(target(f"wg{i}", anim("translateY", *g, RISE, 0)))
        t.append(target(f"gf{i}", anim("fillAlpha", *g)))
    # the pause: a no-op animator on an invisible dot that keeps the animation running until TOTAL
    t.append(target("pause", anim("fillAlpha", DRAWN, HOLD, LIN, 0, 0)))
    return ('<?xml version="1.0" encoding="utf-8"?>\n<!-- Generated by scripts/splash_avd.py: Eframe launch animation (C4). -->\n'
            '<animated-vector xmlns:android="http://schemas.android.com/apk/res/android" xmlns:aapt="http://schemas.android.com/aapt">\n'
            '<aapt:attr name="android:drawable">\n' + vector(True) + '\n</aapt:attr>\n' + "\n".join(t) + "\n</animated-vector>\n")


def preview_html():
    """SVG twin of the animation with the same timeline and Android's interpolators (for a preview video)."""
    import json
    figs = "".join(f'<path class="{n}" d="{d}" fill="none" stroke="{WHITE}" stroke-width="{STROKE}" stroke-linecap="round" stroke-linejoin="round" pathLength="1" stroke-dasharray="1" stroke-dashoffset="1"/>'
                   for n, ps in (("legs", LEGS), ("torso", TORSO), ("arms", ARMS)) for d in ps)
    (x0, y0), (x1, y1) = WAND
    gx, gy = STAR
    hx, hy, hr = HEAD
    glow = "".join(f'<circle cx="{gx:.1f}" cy="{gy:.1f}" r="{STAR_R * k:.1f}" fill="#FFB703" fill-opacity="{a}"/>' for k, a in GLOW)
    word = "".join(f'<path class="gf" d="{d}" fill="{WHITE}" fill-opacity="0"/>' for d in GLYPHS)
    svg = (f'<svg id="s" viewBox="{VB[0]:.1f} {VB[1]:.1f} {VB[2]:.1f} {VB[3]:.1f}" width="{VB[2] * DP_PER_UNIT:.1f}" height="{VB[3] * DP_PER_UNIT:.1f}"><defs>'
           f'<linearGradient id="wg" x1="{x0:.1f}" y1="{y0:.1f}" x2="{x1:.1f}" y2="{y1:.1f}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#B8913A"/><stop offset=".55" stop-color="#F2D58A"/><stop offset="1" stop-color="#FFF4D1"/></linearGradient></defs>'
           f'<g transform="translate({FIG_TX:.2f} {FIG_TY:.2f}) scale({SF})">'
           f'<g id="star" transform="scale(0)">{glow}<path d="{STAR_BIG}" fill="{GOLD}"/><path d="{STAR_CORE}" fill="#FFF4D1"/></g>'
           f'<path id="wand" d="M{x0:.1f} {y0:.1f} L{x1:.1f} {y1:.1f}" stroke="url(#wg)" stroke-width="{WAND_W:.1f}" stroke-linecap="round" pathLength="1" stroke-dasharray="1" stroke-dashoffset="1"/>'
           f'{figs}<circle id="head" cx="{hx}" cy="{hy}" r="{hr}" fill="{WHITE}" transform="scale(0)"/></g>'
           f'<g transform="translate({WORD_TX:.2f} {WORD_TY:.2f}) scale({SW:.4f})">{word}</g></svg>')
    js = """
const TL=%s, GL=%s, STAR=[%s,%s], HEAD=[%s,%s], RISE=%s;
const E={decel:t=>1-Math.pow(1-t,3), over:t=>{t-=1;return t*t*(3*t+2)+1;}, lin:t=>t};
const v=(ms,[a,d,e])=>E[e](Math.min(1,Math.max(0,(ms-a)/d)));
const sc=(el,[x,y],k)=>el.setAttribute('transform',`translate(${x} ${y}) scale(${k}) translate(${-x} ${-y})`);
window.seek=ms=>{
  for(const n of ['legs','torso','arms']) document.querySelectorAll('.'+n).forEach(p=>p.style.strokeDashoffset=1-v(ms,TL[n]));
  sc(document.getElementById('head'),HEAD,ms<TL.head[0]?0:v(ms,TL.head));
  document.getElementById('wand').style.strokeDashoffset=1-v(ms,TL.wand);
  const st=document.getElementById('star'); sc(st,STAR,ms<TL.star[0]?0:v(ms,TL.star)); st.style.opacity=v(ms,TL.star_a);
  document.querySelectorAll('.gf').forEach((g,i)=>{const p=v(ms,GL[i]); g.setAttribute('fill-opacity',p); g.setAttribute('transform',`translate(0 ${RISE*(1-p)})`);});
};
""" % (json.dumps(T), json.dumps([glyph_t(i) for i in range(len(GLYPHS))]), STAR[0], STAR[1], HEAD[0], HEAD[1], RISE)
    return ('<!doctype html><meta charset="utf-8"><style>html,body{margin:0;background:#000;height:100%}'
            '#s{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%)}</style>'
            + svg + "<script>" + js + "seek(0)</script>")


VB = bounds()

if __name__ == "__main__":
    print("logo box", [round(v) for v in VB], f"= {VB[2] * DP_PER_UNIT:.0f}x{VB[3] * DP_PER_UNIT:.0f} dp, length", TOTAL, "ms")
    open(os.path.join(RES, "drawable/logo_draw.xml"), "w").write(avd())
    open(os.path.join(RES, "drawable/logo_static.xml"), "w").write(
        '<?xml version="1.0" encoding="utf-8"?>\n<!-- Generated by scripts/splash_avd.py: finished Eframe logo (C4). -->\n' + vector(False) + "\n")
    if "--preview" in sys.argv:
        out = os.path.join(ROOT, "../../out")
        os.makedirs(out, exist_ok=True)
        open(os.path.join(out, "splash_preview.html"), "w").write(preview_html())
    print("written")
