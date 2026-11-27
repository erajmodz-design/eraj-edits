"""Eframe icon variants (owner, 2026-11-27): no small stars around the wand, a bigger figure, the star in the corner,
other arm and wand positions. The wand is a clean gold vector stick (the wand picture had the small stars baked in).
Writes variants/v{A..D}.svg and variants/sheet.html (big previews + launcher-size previews next to the current icon).
"""
import math, os

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "variants")
WHITE, GOLD = "#F5F6F8", "#FFC83D"
S, FEET_Y, CX = 1.18, 468, 196          # figure scale, feet line and centre in the 512 icon
W = 22                                  # limb thickness (source units)


def tf(p):
    return (CX + (p[0] - 210) * S, FEET_Y + (p[1] - 445) * S)


def limb(*pts):
    return (f'<path d="M{pts[0][0]} {pts[0][1]} ' + " ".join(f"L{x} {y}" for x, y in pts[1:])
            + f'" fill="none" stroke="{WHITE}" stroke-width="{W}" stroke-linecap="round" stroke-linejoin="round"/>')


def star(cx, cy, R, r, n=8, fill=GOLD):
    pts = []
    for i in range(n * 2):
        rr = (R if i % 4 == 0 else R * .62) if i % 2 == 0 else r
        a = math.radians(-90 + i * 180 / n)
        pts.append(f"{cx + rr * math.cos(a):.1f} {cy + rr * math.sin(a):.1f}")
    return f'<path d="M{" L".join(pts)}Z" fill="{fill}"/>'


def star_group(cx, cy, R):
    return (f'<circle cx="{cx}" cy="{cy}" r="{R * 1.7:.0f}" fill="url(#glow)"/>'
            + star(cx, cy, R, R * .22) + star(cx, cy, R * .41, R * .11, fill="#FFF4D1"))


def wand(hand, star_c, star_r):
    dx, dy = star_c[0] - hand[0], star_c[1] - hand[1]
    d = math.hypot(dx, dy)
    ux, uy = dx / d, dy / d
    L = min(118, d - star_r * .75)
    a = (hand[0] - ux * 10, hand[1] - uy * 10)          # starts a bit inside the fist
    b = (hand[0] + ux * L, hand[1] + uy * L)
    return (f'<linearGradient id="wg" gradientUnits="userSpaceOnUse" x1="{a[0]:.1f}" y1="{a[1]:.1f}" x2="{b[0]:.1f}" y2="{b[1]:.1f}">'
            '<stop offset="0" stop-color="#B8913A"/><stop offset=".55" stop-color="#F2D58A"/><stop offset="1" stop-color="#FFF4D1"/></linearGradient>'
            f'<path d="M{a[0]:.1f} {a[1]:.1f} L{b[0]:.1f} {b[1]:.1f}" stroke="url(#wg)" stroke-width="10" stroke-linecap="round"/>'
            f'<circle cx="{b[0]:.1f}" cy="{b[1]:.1f}" r="6" fill="#FFFBEA"/>')


HIP, NECK, SH = (200, 300), (208, 212), (207, 224)
LEGS = [[HIP, (184, 368), (170, 426), (188, 434)], [HIP, (226, 366), (244, 430), (264, 432)]]
HEAD = (212, 174, 27)

# name: (casting arm [elbow, hand], free arm [elbow, hand], star centre, star radius, title)
VARIANTS = {
    "A": ([(248, 208), (288, 180)], [(176, 258), (162, 296)], (410, 104), 46, "Рука прямо к звезде"),
    "B": ([(258, 206), (276, 158)], [(176, 258), (162, 296)], (408, 100), 46, "Рука высоко над головой"),
    "C": ([(252, 238), (282, 202)], [(172, 252), (150, 284)], (412, 106), 46, "Взмах: локоть вперёд, другая рука назад"),
    "C2": ([(252, 238), (282, 202)], [(172, 252), (150, 284)], (412, 106), 46, "C, голова слита с телом"),
    "C3": ([(252, 238), (282, 202)], [(172, 252), (150, 284)], (412, 106), 46, "C2 с короткой шеей"),
    "C4": ([(252, 238), (282, 202)], [(172, 252), (150, 284)], (412, 106), 46, "C, голова чуть крупнее и слита с телом"),
    "D": ([(248, 208), (288, 180)], [(176, 258), (162, 296)], (446, 66), 70, "Большая звезда уходит за край"),
}


# Owner (2026-11-27): in C the head looked separate from the body; in C2 the neck runs into the head.
NECK_INTO_HEAD = {"C2": (211, 182), "C3": (210, 196), "C4": (211, 186)}
# Owner: C2's neck looked too long, so in C3 the head sits right on the shoulders.
HEAD_AT = {"C3": (210, 192, 27), "C4": (212, 177, 31)}
# C3 looked like falling over; C4 keeps C's head place, a slightly bigger head closes most of the neck.


def figure(arm, free, neck=NECK, head=HEAD):
    pts = lambda ps: [tuple(round(v, 1) for v in tf(p)) for p in ps]
    global W
    w0, W = W, round(W * S, 1)
    body = "".join(limb(*pts(l)) for l in LEGS) + limb(*pts([HIP, neck]))
    body += limb(*pts([SH] + free)) + limb(*pts([SH] + arm))
    hx, hy = tf(head[:2])
    body += f'<circle cx="{hx:.1f}" cy="{hy:.1f}" r="{head[2] * S:.1f}" fill="{WHITE}"/>'
    W = w0
    return body


def icon(key):
    arm, free, sc, sr, _ = VARIANTS[key]
    hand = tf(arm[-1])
    defs = ('<defs><radialGradient id="glow"><stop offset="0" stop-color="#FFD966" stop-opacity=".85"/>'
            '<stop offset=".35" stop-color="#FFB703" stop-opacity=".3"/><stop offset="1" stop-color="#FFB703" stop-opacity="0"/></radialGradient>'
            '<clipPath id="r"><rect width="512" height="512" rx="112"/></clipPath></defs>')
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">{defs}<g clip-path="url(#r)">'
            f'<rect width="512" height="512" fill="#000"/>{star_group(*sc, sr)}{wand(hand, sc, sr)}{figure(arm, free, NECK_INTO_HEAD.get(key, NECK), HEAD_AT.get(key, HEAD))}</g></svg>\n')


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    cards = []
    cur = open(os.path.join(HERE, "wizard-icon-gold-noglow.svg")).read()
    for k, v in VARIANTS.items():
        svg = icon(k)
        open(os.path.join(OUT, f"v{k}.svg"), "w").write(svg)
        cards.append((k, v[4], svg))
    small = lambda svg: f'<div class="s">{svg}</div>'
    html = ['<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#2a3fd0;font:600 30px sans-serif;color:#fff;padding:30px;width:1140px}'
            '.c{display:inline-block;width:540px;margin:0 15px 40px 0;vertical-align:top}.c svg{width:540px;height:540px;display:block}'
            '.t{margin:10px 0 12px}.row{display:flex;gap:26px;align-items:center}.s svg{width:120px;height:120px}.s.m svg{width:64px;height:64px}'
            '.k{font-size:56px;font-weight:800}</style>']
    for k, title, svg in cards:
        html.append(f'<div class="c">{svg}<div class="t"><span class="k">{k}</span> — {title}</div>'
                    f'<div class="row">{small(svg)}<div class="s m">{svg}</div><span style="font-size:22px">сейчас:</span><div class="s">{cur}</div></div></div>')
    # ids repeat across inline svgs; first definitions win, which are identical, so the previews stay right
    open(os.path.join(OUT, "sheet.html"), "w").write("".join(html))
    print("ok")
