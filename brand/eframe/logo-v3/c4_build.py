# Concept 4 "frame burst": N crop corners (thick 90-degree L, vertex pointing outward) on a ring + small keyframe diamond in the centre.
import math, sys
N=int(sys.argv[1]) if len(sys.argv)>1 else 8
R=float(sys.argv[2]) if len(sys.argv)>2 else 106   # vertex radius (outer tip)
A=float(sys.argv[3]) if len(sys.argv)>3 else 44    # arm length
W=float(sys.argv[4]) if len(sys.argv)>4 else 20    # stroke width
D=float(sys.argv[5]) if len(sys.argv)>5 else 22    # centre diamond half-size (0 = none)
C=128
def L(theta):
    # local frame: u = outward unit, v = tangent. Outer vertex at R; arms go inward at +/-45deg.
    ux,uy=math.cos(theta),math.sin(theta); vx,vy=-uy,ux
    def P(o,t): return (C+ux*o+vx*t, C+uy*o+vy*t)
    s=math.sqrt(2); k=A/s; w=W*s   # outer arm end offsets
    o0=R
    pts=[P(o0,0),P(o0-k,k),P(o0-k-W/s,k-W/s),P(o0-w,0),P(o0-k-W/s,-(k-W/s)),P(o0-k,-k)]
    return "M"+" L".join(f"{x:.2f} {y:.2f}" for x,y in pts)+"Z"
def body(col,acc):
    paths=[L(-math.pi/2+i*2*math.pi/N) for i in range(N)]
    s=f'<path fill="{col}" d="{" ".join(paths)}"/>'
    if D>0: s+=f'<path fill="{acc}" d="M128 {128-D}L{128+D} 128L128 {128+D}L{128-D} 128Z"/>'
    return s
def svg(vb,b): return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb}"><title>Eframe logo</title>{b}</svg>\n'
O,CY,K="#FF9F0A","#00E5FF","#000000"
open('c4-symbol.svg','w').write(svg('0 0 256 256',body(O,CY)))
open('c4-symbol-black.svg','w').write(svg('0 0 256 256',body(K,K)))
WM=open('../logo-v2/wordmark.d').read(); WW=float(open('../logo-v2/wordmark.w').read())
open('c4-lockup.svg','w').write(svg(f'0 0 {256+56+WW:.0f} 256',body(O,CY)+f'<path fill="#1E2328" transform="translate(312 203)" d="{WM}"/>'))
