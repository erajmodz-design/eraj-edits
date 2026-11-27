"""Builds the native Android launch animation of Eframe (owner, 2026-11-27: "like Kimi, no black frame, smooth").

The drawing now runs inside the system splash window itself (Android 12+ AnimatedVectorDrawable), so it starts the
moment the icon is tapped and plays on the render thread at the screen's full refresh rate. Shapes are the same as
the web splash in www/index.html (figure, wand, star, "Eframe" outlines); the wand is drawn as a gold vector stick.

Writes:
  android/app/src/main/res/drawable-v31/splash_logo.xml   animated icon (hidden at start, draws in, < 1 s)
  android/app/src/main/res/drawable/splash_logo.xml      same logo fully drawn, for Android < 12
  ../../out/splash_preview.html (optional, --preview)      SVG copy with the same timeline, for a preview video
Run: python3 scripts/splash_avd.py [--preview]
"""
import math, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RES = os.path.join(ROOT, "android/app/src/main/res")
VP = 640                      # viewport units = 288 dp; the system shows only the centre circle of 2/3 (192 dp)
C = VP / 2
WHITE, GOLD = "#F5F6F8", "#FFC83D"

# Figure (source coords of the web splash, viewBox 0 0 512 512)
STROKE = 22
LEGS = ["M188 434 L170 426 L184 368 L200 300", "M264 432 L244 430 L226 366 L200 300"]
TORSO = ["M200 300 L208 212"]
ARMS = ["M207 224 L172 258 L158 296", "M207 224 L246 198 L270 168"]
HEAD = (212, 174, 27)
WAND = ((270, 168), (341, 75))  # hand -> tip, same direction as the gold wand picture
STAR = (375, 32)
STAR_BIG = "M375.0 -22.0 L379.6 20.9 L398.7 8.3 L386.1 27.4 L429.0 32.0 L386.1 36.6 L398.7 55.7 L379.6 43.1 L375.0 86.0 L370.4 43.1 L351.3 55.7 L363.9 36.6 L321.0 32.0 L363.9 27.4 L351.3 8.3 L370.4 20.9Z"
STAR_CORE = "M375.0 10.0 L377.3 26.5 L384.6 22.4 L380.5 29.7 L397.0 32.0 L380.5 34.3 L384.6 41.6 L377.3 37.5 L375.0 54.0 L372.7 37.5 L365.4 41.6 L369.5 34.3 L353.0 32.0 L369.5 29.7 L365.4 22.4 L372.7 26.5Z"
GLOW_R = 70

GLYPHS = re.findall(r'class="wz-g" pathLength="1" d="([^"]+)"', open(os.path.join(ROOT, "www/index.html")).read())
assert len(GLYPHS) == 6, "Eframe outlines not found in index.html"
WORD_W, WORD_TOP, WORD_BOT = 357.0, -74.0, 2.0   # glyph box (x 4..361)

# Layout: figure on top, word under it, all inside the visible circle
SF, SW, GAP = 0.66, 0.43, 22
FIG_X0, FIG_X1, FIG_Y0, FIG_Y1 = 148, 429, -22, 445
fig_h, word_h = (FIG_Y1 - FIG_Y0) * SF, (WORD_BOT - WORD_TOP) * SW
top = C - (fig_h + GAP + word_h) / 2 + 6
FIG_TX = C - (FIG_X0 + FIG_X1) / 2 * SF
FIG_TY = top - FIG_Y0 * SF
WORD_TX = C - (4 + 361) / 2 * SW
WORD_TY = top + fig_h + GAP - WORD_TOP * SW

# Timeline in ms (whole drawing < 1000 ms, the platform's limit for the splash icon)
DEC, OVER, LIN = "decel", "over", "lin"
T = {
    "legs": (40, 260, DEC), "torso": (230, 160, DEC), "arms": (350, 180, DEC), "head": (400, 200, OVER),
    "wand": (520, 190, DEC), "star": (700, 270, OVER), "star_a": (700, 90, LIN),
}
def glyph_t(i): return (60 + i * 50, 400, DEC), (440 + i * 50, 260, LIN)
TOTAL = 1000


def check_fit():
    pts = [(x, y) for x in (FIG_X0, FIG_X1) for y in (FIG_Y0, FIG_Y1)]
    far = []
    for p in [(188, 434), (264, 432), (170, 426), (158, 296), (212 - 27, 174 - 27), (429, 32), (375, -22), (375, 86)]:
        far.append((FIG_TX + p[0] * SF, FIG_TY + p[1] * SF))
    gx, gy = STAR[0] * SF + FIG_TX, STAR[1] * SF + FIG_TY
    for a in range(0, 360, 10):
        far.append((gx + GLOW_R * SF * math.cos(math.radians(a)), gy + GLOW_R * SF * math.sin(math.radians(a))))
    for x in (4, 361):
        for y in (WORD_TOP, WORD_BOT):
            far.append((WORD_TX + x * SW, WORD_TY + y * SW))
    r = max(math.hypot(x - C, y - C) for x, y in far)
    limit = VP / 3
    print(f"furthest point {r:.0f} of {limit:.0f} (visible circle radius)")
    assert r < limit * 0.99, "logo does not fit the splash circle"


def circle_path(cx, cy, r):
    return f"M{cx - r} {cy} A{r} {r} 0 1 1 {cx + r} {cy} A{r} {r} 0 1 1 {cx - r} {cy}Z"


INTERP = {DEC: "@android:interpolator/decelerate_cubic", OVER: "@android:anim/overshoot_interpolator", LIN: "@android:anim/linear_interpolator"}


def vector(animated):
    """VectorDrawable body. animated=True: everything starts hidden (the animator reveals it)."""
    h = animated
    trim = ' android:trimPathEnd="0"' if h else ""
    hide = "0" if h else "1"
    o = []
    o.append(f'<group android:name="fig" android:translateX="{FIG_TX:.2f}" android:translateY="{FIG_TY:.2f}" android:scaleX="{SF}" android:scaleY="{SF}">')
    gx, gy = STAR
    o.append(f'<group android:name="star" android:pivotX="{gx}" android:pivotY="{gy}" android:scaleX="{hide}" android:scaleY="{hide}">')
    o.append(f'<path android:name="glow" android:pathData="{circle_path(gx, gy, GLOW_R)}" android:fillAlpha="{hide}">'
             f'<aapt:attr name="android:fillColor"><gradient android:type="radial" android:centerX="{gx}" android:centerY="{gy}" android:gradientRadius="{GLOW_R}">'
             '<item android:offset="0" android:color="#C0FFD966"/><item android:offset="0.4" android:color="#50FFB703"/><item android:offset="1" android:color="#00FFB703"/>'
             '</gradient></aapt:attr></path>')
    o.append(f'<path android:name="star_big" android:pathData="{STAR_BIG}" android:fillColor="{GOLD}" android:fillAlpha="{hide}"/>')
    o.append(f'<path android:name="star_core" android:pathData="{STAR_CORE}" android:fillColor="#FFF4D1" android:fillAlpha="{hide}"/>')
    o.append('</group>')
    (x0, y0), (x1, y1) = WAND
    o.append(f'<path android:name="wand" android:pathData="M{x0} {y0} L{x1} {y1}" android:strokeWidth="8" android:strokeLineCap="round"{trim}>'
             f'<aapt:attr name="android:strokeColor"><gradient android:type="linear" android:startX="{x0}" android:startY="{y0}" android:endX="{x1}" android:endY="{y1}">'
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
    o.append(f'<group android:name="word" android:translateX="{WORD_TX:.2f}" android:translateY="{WORD_TY:.2f}" android:scaleX="{SW}" android:scaleY="{SW}">')
    for i, d in enumerate(GLYPHS):
        o.append(f'<path android:name="gf{i}" android:pathData="{d}" android:fillColor="{WHITE}" android:fillAlpha="{hide}"/>')
        if h:
            o.append(f'<path android:name="gs{i}" android:pathData="{d}" android:strokeColor="{WHITE}" android:strokeWidth="2.6" '
                     f'android:strokeLineJoin="round" android:trimPathEnd="0"/>')
    o.append('</group>')
    return ("<vector xmlns:android=\"http://schemas.android.com/apk/res/android\" xmlns:aapt=\"http://schemas.android.com/aapt\" "
            f'android:width="288dp" android:height="288dp" android:viewportWidth="{VP}" android:viewportHeight="{VP}">\n  '
            + "\n  ".join(o) + "\n</vector>")


def anim(prop, start, dur, interp, frm=0, to=1, typ="floatType"):
    return (f'<objectAnimator android:propertyName="{prop}" android:startOffset="{start}" android:duration="{dur}" '
            f'android:valueFrom="{frm}" android:valueTo="{to}" android:valueType="{typ}" android:interpolator="{INTERP[interp]}"/>')


def target(name, *anims):
    body = anims[0] if len(anims) == 1 else "<set>" + "".join(anims) + "</set>"
    return (f'<target android:name="{name}"><aapt:attr name="android:animation">{body}</aapt:attr></target>')


def avd():
    t = []
    for name, n in (("legs", 2), ("torso", 1), ("arms", 2)):
        for i in range(n):
            t.append(target(f"{name}{i}", anim("trimPathEnd", *T[name])))
    t.append(target("head", anim("scaleX", *T["head"]), anim("scaleY", *T["head"])))
    t.append(target("wand", anim("trimPathEnd", *T["wand"])))
    t.append(target("star", anim("scaleX", *T["star"]), anim("scaleY", *T["star"])))
    for p in ("glow", "star_big", "star_core"):
        t.append(target(p, anim("fillAlpha", *T["star_a"])))
    for i in range(len(GLYPHS)):
        s, f = glyph_t(i)
        t.append(target(f"gs{i}", anim("trimPathEnd", *s)))
        t.append(target(f"gf{i}", anim("fillAlpha", *f)))
    return ('<?xml version="1.0" encoding="utf-8"?>\n<!-- Generated by scripts/splash_avd.py: Eframe launch animation. -->\n'
            '<animated-vector xmlns:android="http://schemas.android.com/apk/res/android" xmlns:aapt="http://schemas.android.com/aapt">\n'
            '<aapt:attr name="android:drawable">\n' + vector(True) + '\n</aapt:attr>\n' + "\n".join(t) + "\n</animated-vector>\n")


def preview_html():
    """SVG twin of the animation with the same timeline and Android's interpolators (for a preview video)."""
    import json
    tl = dict(T)
    glyphs = [glyph_t(i) for i in range(len(GLYPHS))]
    figs = "".join(f'<path class="{n}" d="{d}" fill="none" stroke="{WHITE}" stroke-width="{STROKE}" stroke-linecap="round" stroke-linejoin="round" pathLength="1" stroke-dasharray="1" stroke-dashoffset="1"/>'
                   for n, ps in (("legs", LEGS), ("torso", TORSO), ("arms", ARMS)) for d in ps)
    (x0, y0), (x1, y1) = WAND
    gx, gy = STAR
    hx, hy, hr = HEAD
    word = "".join(f'<path class="gs" d="{d}" fill="none" stroke="{WHITE}" stroke-width="2.6" pathLength="1" stroke-dasharray="1" stroke-dashoffset="1"/>'
                   f'<path class="gf" d="{d}" fill="{WHITE}" fill-opacity="0"/>' for d in GLYPHS)
    svg = (f'<svg id="s" viewBox="0 0 {VP} {VP}"><defs><radialGradient id="gl" cx="{gx}" cy="{gy}" r="{GLOW_R}" gradientUnits="userSpaceOnUse">'
           '<stop offset="0" stop-color="#FFD966" stop-opacity=".75"/><stop offset=".4" stop-color="#FFB703" stop-opacity=".31"/><stop offset="1" stop-color="#FFB703" stop-opacity="0"/></radialGradient>'
           f'<linearGradient id="wg" x1="{x0}" y1="{y0}" x2="{x1}" y2="{y1}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#B8913A"/><stop offset=".55" stop-color="#F2D58A"/><stop offset="1" stop-color="#FFF4D1"/></linearGradient></defs>'
           f'<g transform="translate({FIG_TX:.2f} {FIG_TY:.2f}) scale({SF})">'
           f'<g id="star" transform="scale(0)"><circle cx="{gx}" cy="{gy}" r="{GLOW_R}" fill="url(#gl)"/><path d="{STAR_BIG}" fill="{GOLD}"/><path d="{STAR_CORE}" fill="#FFF4D1"/></g>'
           f'<path id="wand" d="M{x0} {y0} L{x1} {y1}" stroke="url(#wg)" stroke-width="8" stroke-linecap="round" pathLength="1" stroke-dasharray="1" stroke-dashoffset="1"/>'
           f'{figs}<circle id="head" cx="{hx}" cy="{hy}" r="{hr}" fill="{WHITE}" transform="scale(0)"/></g>'
           f'<g transform="translate({WORD_TX:.2f} {WORD_TY:.2f}) scale({SW})">{word}</g></svg>')
    js = """
const TL=%s, GL=%s, STAR=[%s,%s], HEAD=[%s,%s];
const E={decel:t=>1-Math.pow(1-t,3), over:t=>{t-=1;return t*t*(3*t+2)+1;}, lin:t=>t};
const v=(ms,[a,d,e])=>E[e](Math.min(1,Math.max(0,(ms-a)/d)));
const sc=(el,[x,y],k)=>el.setAttribute('transform',`translate(${x} ${y}) scale(${k}) translate(${-x} ${-y})`);
window.seek=ms=>{
  for(const n of ['legs','torso','arms']) document.querySelectorAll('.'+n).forEach(p=>p.style.strokeDashoffset=1-v(ms,TL[n]));
  sc(document.getElementById('head'),HEAD,ms<TL.head[0]?0:v(ms,TL.head));
  document.getElementById('wand').style.strokeDashoffset=1-v(ms,TL.wand);
  const st=document.getElementById('star'); sc(st,STAR,ms<TL.star[0]?0:v(ms,TL.star)); st.style.opacity=v(ms,TL.star_a);
  const gs=document.querySelectorAll('.gs'), gf=document.querySelectorAll('.gf');
  GL.forEach(([s,f],i)=>{gs[i].style.strokeDashoffset=1-v(ms,s); gf[i].setAttribute('fill-opacity',v(ms,f));});
};
""" % (json.dumps(tl), json.dumps(glyphs), STAR[0], STAR[1], HEAD[0], HEAD[1])
    return ('<!doctype html><meta charset="utf-8"><style>html,body{margin:0;background:#000;height:100%}'
            '#s{position:absolute;left:50%;top:50%;width:288px;height:288px;transform:translate(-50%,-50%)}</style>'
            + svg + "<script>" + js + "seek(0)</script>")


if __name__ == "__main__":
    check_fit()
    os.makedirs(os.path.join(RES, "drawable-v31"), exist_ok=True)
    open(os.path.join(RES, "drawable-v31/splash_logo.xml"), "w").write(avd())
    open(os.path.join(RES, "drawable/splash_logo.xml"), "w").write(
        '<?xml version="1.0" encoding="utf-8"?>\n<!-- Generated by scripts/splash_avd.py: Eframe logo for the splash on Android < 12. -->\n'
        + vector(False) + "\n")
    if "--preview" in sys.argv:
        out = os.path.join(ROOT, "../../out")
        os.makedirs(out, exist_ok=True)
        open(os.path.join(out, "splash_preview.html"), "w").write(preview_html())
    print("written")
