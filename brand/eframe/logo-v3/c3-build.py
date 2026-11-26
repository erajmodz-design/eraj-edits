# Concept 3 "Кривая в квадрате": gradient rounded tile, one white easing curve between two keyframe diamonds.
# Construction: tile 16..240 (r 56); curve = cubic ease-in-out P0(70,186) C(150,186)(106,70) P3(186,70),
# stroke W expanded to a filled outline; diamonds (half-diagonal D) centred on both end points.
import math, sys
W=float(sys.argv[1]) if len(sys.argv)>1 else 26; D=float(sys.argv[2]) if len(sys.argv)>2 else 26
P=[(62,194),(158,194),(98,62),(194,62)]
def bz(t):
    u=1-t; return tuple(u**3*P[0][i]+3*u*u*t*P[1][i]+3*u*t*t*P[2][i]+t**3*P[3][i] for i in (0,1))
def d(t):
    u=1-t; return tuple(3*u*u*(P[1][i]-P[0][i])+6*u*t*(P[2][i]-P[1][i])+3*t*t*(P[3][i]-P[2][i]) for i in (0,1))
GAP=D+7
def far(t,e):
    x,y=bz(t); return math.hypot(x-e[0],y-e[1])
t0=next(k/400 for k in range(400) if far(k/400,P[0])>=GAP); t1=next(1-k/400 for k in range(400) if far(1-k/400,P[3])>=GAP)
N=40; L=[];R=[]
for k in range(N+1):
    t=t0+(t1-t0)*k/N; x,y=bz(t); dx,dy=d(t); n=math.hypot(dx,dy); nx,ny=-dy/n,dx/n
    L.append((x+nx*W/2,y+ny*W/2)); R.append((x-nx*W/2,y-ny*W/2))
pts=L+R[::-1]
curve='M'+' L'.join(f'{x:.1f} {y:.1f}' for x,y in pts)+'Z'
def dia(cx,cy): return f'M{cx} {cy-D}L{cx+D} {cy}L{cx} {cy+D}L{cx-D} {cy}Z'
shapes=curve+dia(*P[0])+dia(*P[3])
white=''.join(f'<path fill="#fff" d="{p}"/>' for p in (curve,dia(*P[0]),dia(*P[3])))
tile='M72 16H184A56 56 0 0 1 240 72V184A56 56 0 0 1 184 240H72A56 56 0 0 1 16 184V72A56 56 0 0 1 72 16Z'
grad=('<defs><linearGradient id="g" x1="16" y1="240" x2="240" y2="16" gradientUnits="userSpaceOnUse">'
      '<stop offset="0" stop-color="#00B8E0"/><stop offset=".3" stop-color="#1CC4AE"/><stop offset=".72" stop-color="#F4A418"/><stop offset="1" stop-color="#FF7A1A"/></linearGradient></defs>')
hdr='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><title>Eframe logo</title>'
open('c3-symbol.svg','w').write(hdr+grad+f'<path fill="url(#g)" d="{tile}"/>{white}</svg>\n')
# one colour: black tile with the curve and keys knocked out. Union the white shapes first (nonzero), then cut with an
# evenodd compound would mis-handle overlaps, so draw white over black instead and also give a true knockout via mask-free
# approach: tile path + shapes path in one evenodd path works because curve and diamonds overlap only at the ends.
open('c3-symbol-black.svg','w').write(hdr+f'<path fill-rule="evenodd" d="{tile}{shapes}"/></svg>\n')  # curve and keys are real holes
WM=open('../logo-v2/wordmark.d').read(); WW=float(open('../logo-v2/wordmark.w').read())
open('c3-lockup.svg','w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {256+56+WW:.0f} 256"><title>Eframe logo</title>'+grad+
    f'<path fill="url(#g)" d="{tile}"/>{white}<path fill="#1E2328" transform="translate(312 203)" d="{WM}"/></svg>\n')
