# Eframe mark from the owner's idea: a person steps forward and, with a thin wand, conjures a glowing gold star.
# White figure on black, gold star, gold-blue sparkles around the wand tip. Pose kept physically plausible:
# weight on the front foot, back heel lifted, torso leaning into the reach, the free arm back for balance.
import math
GOLD, GOLD2, BLUE, WHITE = '#FFC83D', '#FFE9A3', '#4FC3FF', '#F5F6F8'
W = 22  # limb thickness
def limb(*pts): return f'<path d="M{pts[0][0]} {pts[0][1]} ' + ' '.join(f'L{x} {y}' for x, y in pts[1:]) + f'" fill="none" stroke="{WHITE}" stroke-width="{W}" stroke-linecap="round" stroke-linejoin="round"/>'
def star(cx, cy, R, r, n=8, rot=-90, fill=GOLD):
    pts = []
    for i in range(n * 2):
        rr = (R if i % 4 == 0 else R * .62) if i % 2 == 0 else r   # long and short rays alternate, like the owner's star
        a = math.radians(rot + i * 180 / n)
        pts.append(f'{cx + rr * math.cos(a):.1f} {cy + rr * math.sin(a):.1f}')
    return f'<path d="M{" L".join(pts)}Z" fill="{fill}"/>'
def spark(cx, cy, s, c): return f'<path d="M{cx} {cy-s} Q{cx} {cy} {cx+s} {cy} Q{cx} {cy} {cx} {cy+s} Q{cx} {cy} {cx-s} {cy} Q{cx} {cy} {cx} {cy-s}Z" fill="{c}"/>'
def body():
    # relaxed, effortless cast: upright torso, small easy step, the casting arm lifted with a light wrist flick
    hip, neck = (200, 300), (208, 212)
    return ''.join([
        limb(hip, (184, 368), (170, 426), (188, 434)),        # back leg, easy step
        limb(hip, (226, 366), (244, 430), (264, 432)),        # front leg
        limb(hip, neck),                                      # upright torso
        limb((207, 224), (172, 258), (158, 296)),             # free arm relaxed, a little away from the body
        limb((207, 224), (246, 198), (270, 168)),             # casting arm, no strain
        f'<circle cx="212" cy="174" r="27" fill="{WHITE}"/>',
        f'<path d="M270 168 L300 128" stroke="{GOLD2}" stroke-width="7" stroke-linecap="round"/>',  # the wand
    ])
def magic():
    g = ('<radialGradient id="glow"><stop offset="0" stop-color="#FFD966" stop-opacity=".9"/>'
         '<stop offset=".35" stop-color="#FFB703" stop-opacity=".35"/><stop offset="1" stop-color="#FFB703" stop-opacity="0"/></radialGradient>'
         '<radialGradient id="tip"><stop offset="0" stop-color="#BDEBFF" stop-opacity=".9"/><stop offset="1" stop-color="#4FC3FF" stop-opacity="0"/></radialGradient>')
    # a light trail of sparks travels from the wand tip across the gap to the star
    P0, P1, P2 = (304, 122), (350, 40), (420, 66)
    trail = ''
    for i in range(1, 8):
        t = i / 8
        x = (1-t)**2*P0[0] + 2*(1-t)*t*P1[0] + t*t*P2[0]; y = (1-t)**2*P0[1] + 2*(1-t)*t*P1[1] + t*t*P2[1]
        trail += spark(round(x), round(y), 3 + (i % 3), GOLD if i % 2 else BLUE)
    around = ''.join(spark(x, y, s_, c) for x, y, s_, c in ((292, 116, 5, GOLD), (314, 136, 4, BLUE), (296, 140, 3, GOLD), (318, 112, 3, BLUE)))
    return (f'<defs>{g}</defs><circle cx="440" cy="70" r="92" fill="url(#glow)"/><circle cx="300" cy="128" r="22" fill="url(#tip)"/>'
            + trail + around + star(440, 70, 54, 12) + star(440, 70, 22, 6, fill='#FFF4D1'))
def mark(): return f'<g transform="translate(256 262) scale(.82) translate(-317 -236)">{magic()}{body()}</g>'
def icon(): return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="112" fill="#000"/>{mark()}</svg>\n'
open('wizard-icon.svg', 'w').write(icon())
open('wizard-mark.svg', 'w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">{mark()}</svg>\n')
