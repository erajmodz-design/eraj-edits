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
    hip, neck = (220, 300), (246, 210)
    return ''.join([
        limb(hip, (196, 366), (168, 424), (184, 436)),        # back leg, heel up, toes down
        limb(hip, (262, 360), (290, 428), (316, 430)),        # front leg, foot flat, carrying the weight
        limb(hip, neck),                                      # torso leaning into the reach
        limb((244, 222), (206, 250), (180, 286)),             # free arm back for balance
        limb((244, 222), (292, 176), (326, 134)),             # casting arm
        f'<circle cx="262" cy="172" r="27" fill="{WHITE}"/>', # head turned to the star
        f'<path d="M326 134 L366 86" stroke="{GOLD2}" stroke-width="7" stroke-linecap="round"/>',  # the wand
    ])
def magic():
    g = ('<radialGradient id="glow"><stop offset="0" stop-color="#FFD966" stop-opacity=".9"/>'
         '<stop offset=".35" stop-color="#FFB703" stop-opacity=".35"/><stop offset="1" stop-color="#FFB703" stop-opacity="0"/></radialGradient>'
         '<radialGradient id="tip"><stop offset="0" stop-color="#BDEBFF" stop-opacity=".9"/><stop offset="1" stop-color="#4FC3FF" stop-opacity="0"/></radialGradient>')
    trail = ''.join(spark(366 + 10 * i, 82 - 8 * i - (i % 2) * 6, 4 + (i % 2) * 2, GOLD if i % 2 else BLUE) for i in range(1, 4))
    around = ''.join(spark(x, y, s, c) for x, y, s, c in ((352, 70, 6, GOLD), (380, 100, 5, BLUE), (344, 98, 4, BLUE), (372, 64, 3, GOLD), (386, 82, 3, GOLD), (356, 112, 3, GOLD)))
    return (f'<defs>{g}</defs><circle cx="410" cy="78" r="92" fill="url(#glow)"/><circle cx="366" cy="86" r="26" fill="url(#tip)"/>'
            + star(410, 78, 54, 12) + star(410, 78, 22, 6, fill='#FFF4D1') + trail + around)
def mark(): return f'<g transform="translate(256 262) scale(.84) translate(-309 -236)">{magic()}{body()}</g>'
def icon(): return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="112" fill="#000"/>{mark()}</svg>\n'
open('wizard-icon.svg', 'w').write(icon())
open('wizard-mark.svg', 'w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">{mark()}</svg>\n')
