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
def wand(a, b):
    # a realistic magic wand drawn in its own frame (along +x) and rotated into the hand:
    # a lacquered black shaft with a soft highlight, polished gold tip and butt caps
    import math as m
    L = m.hypot(b[0]-a[0], b[1]-a[1]); ang = m.degrees(m.atan2(b[1]-a[1], b[0]-a[0])); h = 6.2
    defs = ('<linearGradient id="shaft" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7A808A"/>'
            '<stop offset=".28" stop-color="#2A2D33"/><stop offset=".7" stop-color="#0E0F12"/><stop offset="1" stop-color="#22252A"/></linearGradient>'
            '<linearGradient id="gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF3C4"/>'
            '<stop offset=".35" stop-color="#F2C14E"/><stop offset=".75" stop-color="#B07A14"/><stop offset="1" stop-color="#E3AE3E"/></linearGradient>')
    T = L - 15
    halo = ''.join(f'<path d="M14 0 L{L+2:.1f} 0" stroke="#FFD36B" stroke-opacity="{op}" stroke-width="{w}" stroke-linecap="round"/>'
                   for w, op in ((40, .06), (30, .09), (22, .13), (15, .2)))   # soft glow only around the wand
    return (f'<defs>{defs}</defs><g transform="translate({a[0]} {a[1]}) rotate({ang:.2f})">{halo}'
            f'<rect x="0" y="{-h}" width="{T:.1f}" height="{2*h}" rx="1.5" fill="url(#shaft)"/>'
            f'<path d="M{T:.1f} {-h-.6} L{L-3:.1f} {-h+.8} L{L:.1f} 0 L{L-3:.1f} {h-.8} L{T:.1f} {h+.6} Z" fill="url(#gold)"/>'
            f'<rect x="{T-2:.1f}" y="{-h-.6}" width="2.2" height="{2*h+1.2}" fill="#8C5F0E"/>'
            f'</g>')
def star5(cx, cy, R, c=GOLD):
    import math as m
    pts = [f'{cx+(R if i%2==0 else R*.45)*m.cos(m.radians(-90+i*36)):.1f} {cy+(R if i%2==0 else R*.45)*m.sin(m.radians(-90+i*36)):.1f}' for i in range(10)]
    return f'<path d="M{" L".join(pts)}Z" fill="{c}" stroke="{c}" stroke-width="1.5" stroke-linejoin="round"/>'
def body():
    # relaxed, effortless cast: upright torso, small easy step, the casting arm lifted with a light wrist flick
    hip, neck = (200, 300), (208, 212)
    return ''.join([
        wand((270, 168), (330, 90)),                        # starts in the hand, drawn under it
        limb(hip, (184, 368), (170, 426), (188, 434)),        # back leg, easy step
        limb(hip, (226, 366), (244, 430), (264, 432)),        # front leg
        limb(hip, neck),                                      # upright torso
        limb((207, 224), (172, 258), (158, 296)),             # free arm relaxed, a little away from the body
        limb((207, 224), (246, 198), (270, 168)),             # casting arm, no strain
        f'<circle cx="212" cy="174" r="27" fill="{WHITE}"/>',
    ])
def magic():
    g = ('<radialGradient id="glow"><stop offset="0" stop-color="#FFD966" stop-opacity=".9"/>'
         '<stop offset=".35" stop-color="#FFB703" stop-opacity=".35"/><stop offset="1" stop-color="#FFB703" stop-opacity="0"/></radialGradient>'
         '<radialGradient id="tip"><stop offset="0" stop-color="#BDEBFF" stop-opacity=".9"/><stop offset="1" stop-color="#4FC3FF" stop-opacity="0"/></radialGradient>')
    tips = [(292, 104, 8), (322, 112, 6), (318, 90, 5), (296, 132, 5), (330, 132, 4), (306, 82, 3.5)]
    small = ''.join(star5(x, y, r) for x, y, r in tips)
    tipglow = '<radialGradient id="tg"><stop offset="0" stop-color="#FFE08A" stop-opacity=".75"/><stop offset="1" stop-color="#FFC83D" stop-opacity="0"/></radialGradient>'
    return (f'<defs>{g}{tipglow}</defs><circle cx="440" cy="70" r="92" fill="url(#glow)"/>'
            + star(440, 70, 54, 12) + star(440, 70, 22, 6, fill='#FFF4D1'))
def mark(): return f'<g transform="translate(256 262) scale(.82) translate(-317 -236)">{magic()}{body()}</g>'
def icon(): return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="112" fill="#000"/>{mark()}</svg>\n'
open('wizard-icon.svg', 'w').write(icon())
open('wizard-mark.svg', 'w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">{mark()}</svg>\n')
