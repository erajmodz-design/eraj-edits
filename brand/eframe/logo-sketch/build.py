# Eframe logo from the owner's notebook sketch (2026-11-26): flat 2D, transparent background.
# E: semi-transparent orange inside, dark outline; top arm curves up into black scissors that cut it
# (sky-blue glow at the cut, natural gold where the blades bite, little "snip" dashes above);
# a film strip above the E; a semi-transparent red-orange wave under it that the bottom arm flows into.
E = ("M126 470 V236 Q126 176 186 168 L292 158 Q330 154 344 122 L366 136 Q352 192 300 202 "
     "L200 210 Q182 212 182 230 V300 H336 L372 292 L344 344 H182 V430 Q182 452 204 452 H296 "
     "Q344 452 370 486 L392 528 Q350 506 300 508 H186 Q126 508 126 470 Z")
OUT = "#22304F"
import math
def blade(px,py,tx,ty,w):
    dx,dy=tx-px,ty-py; L=math.hypot(dx,dy); nx,ny=-dy/L,dx/L
    # tapered blade with a straight cutting edge, back edge slightly curved
    p1=(px+nx*w,py+ny*w); p2=(px-nx*w*.4,py-ny*w*.4)
    c=(px+dx*.55+nx*w*.9,py+dy*.55+ny*w*.9)
    return f'M{p2[0]:.1f} {p2[1]:.1f} L{tx:.1f} {ty:.1f} Q{c[0]:.1f} {c[1]:.1f} {p1[0]:.1f} {p1[1]:.1f} Z'
def handle(px,py,rx,ry):
    return f'<path d="M{px:.1f} {py:.1f} L{rx:.1f} {ry:.1f}" stroke="#111418" stroke-width="9" stroke-linecap="round"/><circle cx="{rx+12:.1f}" cy="{ry-6:.1f}" r="16" fill="none" stroke="#111418" stroke-width="8"/>'
def scissors():
    P=(384,104)
    return ('<g>'+handle(*P,414,74)+handle(*P,428,108)+
      f'<path d="{blade(*P,326,104,9)}" fill="#1A1E24"/>'+
      f'<path d="{blade(*P,342,152,9)}" fill="#2A3038"/>'+
      f'<circle cx="{P[0]}" cy="{P[1]}" r="6" fill="#D4A12A" stroke="#111418" stroke-width="2"/></g>')
def svg(extra_bg=""):
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="40 10 470 580">
<defs>
 <linearGradient id="wave" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#E8352C" stop-opacity=".55"/><stop offset="1" stop-color="#FF9F0A" stop-opacity=".75"/></linearGradient>
 <linearGradient id="gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F6D77A"/><stop offset=".5" stop-color="#D4A12A"/><stop offset="1" stop-color="#A97A12"/></linearGradient>
 <radialGradient id="sky"><stop offset="0" stop-color="#9FE4FF" stop-opacity=".95"/><stop offset=".45" stop-color="#6CCBFF" stop-opacity=".45"/><stop offset="1" stop-color="#6CCBFF" stop-opacity="0"/></radialGradient>
</defs>{extra_bg}
<!-- film strip above the E -->
<g transform="rotate(-8 210 80)">
 <rect x="96" y="54" width="230" height="58" rx="6" fill="{OUT}"/>
 {''.join(f'<rect x="{104+i*18}" y="58" width="9" height="7" rx="1.5" fill="#fff"/><rect x="{104+i*18}" y="101" width="9" height="7" rx="1.5" fill="#fff"/>' for i in range(12))}
 {''.join(f'<rect x="{104+i*74}" y="69" width="64" height="28" rx="3" fill="#FFD9A0"/>' for i in range(3))}
</g>
<!-- wave under the E -->
<path d="M70 520 C120 492 170 548 230 524 C290 500 340 528 392 518 C420 512 446 514 472 528 C444 530 418 534 392 546 C340 570 292 536 232 560 C172 584 120 548 70 520 Z" fill="url(#wave)"/>
<!-- the E -->
<path d="{E}" fill="#FF9F0A" fill-opacity=".78" stroke="{OUT}" stroke-width="7" stroke-linejoin="round"/>
<!-- sky-blue glow at the cut -->
<circle cx="352" cy="128" r="52" fill="url(#sky)"/>
<!-- gold where the blades bite -->
<path d="M340 124 L368 138 L376 120 L352 110 Z" fill="url(#gold)" stroke="{OUT}" stroke-width="4" stroke-linejoin="round"/>
<!-- scissors: two blades open around the E's tip, pivot screw, two finger rings -->
{scissors()}
<!-- snip sound dashes -->
<g stroke="{OUT}" stroke-width="5" stroke-linecap="round">
 <path d="M392 52 L388 34"/><path d="M412 46 L418 30"/><path d="M372 62 L358 50"/>
</g>
</svg>
'''
open('eframe-sketch-logo.svg','w').write(svg())
open('eframe-sketch-logo-on-white.svg','w').write(svg('<rect x="40" y="10" width="470" height="580" fill="#fff"/>'))
