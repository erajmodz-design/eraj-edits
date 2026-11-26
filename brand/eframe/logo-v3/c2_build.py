# Concept 2 "Ромб-ключ": a keyframe diamond with gently concave sides (sag s) and a diamond-shaped "frame" window
# cut through the centre (evenodd). Gentle sag keeps it an editor keyframe, unlike Gemini's deep 4-point sparkle.
import sys
C=128
def diamond(r,sag,tip=0.0):
    # vertices top,right,bottom,left; each side a quadratic whose control point is pulled toward the centre by `sag`.
    # tip>0 rounds every vertex: the side starts `tip` (fraction of the side) away from it and a Q passes the corner.
    v=[(C,C-r),(C+r,C),(C,C+r),(C-r,C)]
    lerp=lambda a,b,t:(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t)
    segs=[]
    for i in range(4):
        a,b=v[i],v[(i+1)%4]; mx,my=(a[0]+b[0])/2,(a[1]+b[1])/2
        segs.append((a,b,(mx+(C-mx)*sag,my+(C-my)*sag)))
    f=lambda p:f"{p[0]:.1f} {p[1]:.1f}"
    d=""
    for i,(a,b,c) in enumerate(segs):
        s0=lerp(a,c,tip*2) if tip else a; s1=lerp(b,c,tip*2) if tip else b
        c1=lerp(lerp(a,c,tip*2),lerp(c,b,tip*2),.5) if tip else c
        d+=("M" if i==0 else "L")+f(s0) if tip or i==0 else ""
        d+=f"Q{f(c)} {f(s1)}"
        if tip: d+=f"Q{f(b)} {f(lerp(b,segs[(i+1)%4][2],tip*2))}"
    return d+"Z"
R,SAG,HR,HSAG=[float(x) for x in sys.argv[1:5]] if len(sys.argv)>4 else (108,.08,34,.06)
D=diamond(R,SAG,.07)+diamond(HR,HSAG,.10)
grad='<defs><linearGradient id="g" x1="40" y1="40" x2="216" y2="216" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#00E5FF"/><stop offset=".3" stop-color="#4FD3FA"/><stop offset=".5" stop-color="#B9C9C2"/><stop offset=".7" stop-color="#FFB25A"/><stop offset="1" stop-color="#FF9F0A"/></linearGradient></defs>'
def svg(vb,body,title="Eframe logo"): return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb}"><title>{title}</title>{body}</svg>\n'
open('c2-symbol.svg','w').write(svg('0 0 256 256',grad+f'<path fill="url(#g)" fill-rule="evenodd" d="{D}"/>'))
open('c2-symbol-black.svg','w').write(svg('0 0 256 256',f'<path fill="#000" fill-rule="evenodd" d="{D}"/>'))
WM=open('../logo-v2/wordmark.d').read(); WW=float(open('../logo-v2/wordmark.w').read())
open('c2-lockup.svg','w').write(svg(f'0 0 {256+56+WW:.0f} 256',grad+f'<path fill="url(#g)" fill-rule="evenodd" d="{D}"/><path fill="#1E2328" transform="translate(312 203)" d="{WM}"/>'))
