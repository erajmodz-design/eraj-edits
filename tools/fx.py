"""Effect library: base (zoom + crop to 1080 square), grade, flash, outline, 3D card, and G(kind,dur) filter graphs.
Kinds: intro zoomblur glint tilt echo outline spin swoosh whipzoom card cardflash leak darkblur redout black.
Set NAME before use (intro brightness).
"""
NAME="default"
FPS=60
import os
W=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','templates')
def base(z0=1.0,z1=1.08,n=60,rot=None):
    r=f"scale=-2:1620,crop=1620:1620,fps=60,setpts=PTS-STARTPTS,zoompan=z='{z0}+({z1}-{z0})*on/{n}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=1080x1080:fps=60"
    if rot is not None: r+=f",rotate=a='{rot}':fillcolor=black,scale=1300:1300,crop=1080:1080"
    return r+",format=gbrp"
GRADE="colorbalance=rs=-0.06:gs=0.01:bs=0.08:rh=0.04:bh=-0.03,eq=contrast=1.14:saturation=0.82:brightness=-0.03"
def flash(a,d,k): return f"eq=brightness='if(between(t,{a},{a+d}),{k}*(1-(t-{a})/{d}),0)':eval=frame"
def outline(x):  # white-pink neon outline + scaled ghost
    return (f"{x}split=3[o1][o2][o3];[o2]format=gbrp,edgedetect=low=0.07:high=0.22,format=gbrp,colorchannelmixer=rr=1:gg=0.42:bb=0.58,split[e1][e2];"
            f"[e1]gblur=sigma=2[eg];[e2]gblur=sigma=12[eb];[eg][eb]blend=all_mode=screen:all_opacity=0.8[ee];"
            f"[o3]format=gbrp,edgedetect=low=0.07:high=0.22,format=gbrp,colorchannelmixer=rr=1:gg=0.3:bb=0.45,scale=1188:1188,crop=1080:1080,gblur=sigma=3[gh];"
            f"[o1]format=gbrp[o1f];[o1f][ee]blend=all_mode=screen:all_opacity=0.85[ox];[ox][gh]blend=all_mode=screen:all_opacity=0.5")
def card(n,edge,bgtint,pre="",sides=False,backlight=False):
    A=[(250,150),(880,120),(230,960),(900,990)]; B=[(170,110),(940,190),(130,1000),(960,920)]
    P=":".join(f"x{i}='{a[0]}+({b[0]}-{a[0]})*in/{n}':y{i}='{a[1]}+({b[1]}-{a[1]})*in/{n}'" for i,(a,b) in enumerate(zip(A,B)))
    P=f"perspective={P}:sense=destination:eval=frame:interpolation=linear"
    g=(f"[0:v]{base(1.0,1.05,n)},{pre}split[bg][c];"
       f"[bg]gblur=sigma=30,eq=brightness=-0.32:saturation=0.6,{bgtint}")
    if sides: g+=",drawbox=x=0:y=0:w=150:h=1080:color=0xa0001c@0.9:t=fill,drawbox=x=930:y=0:w=150:h=1080:color=0xa0001c@0.9:t=fill"
    g+=("[bg2];"
        f"[c]scale=1036:1036,"+ (f"{flash(0,0.35,0.55)}," if backlight else "") +
        f"drawbox=x=0:y=0:w=1036:h=1036:color={edge}:t=9,pad=1080:1080:22:22:black,{P},format=rgba[cp];"
        f"color=black:s=1080x1080:r=60,drawbox=x=22:y=22:w=1036:h=1036:color=white:t=fill,{P},format=gray[m];"
        f"[cp][m]alphamerge,split[ca][cg];[cg]gblur=sigma=14[glow];[bg2][glow]overlay[bgg];[bgg][ca]overlay=shortest=1")
    return g
def G(kind,dur):
    n=round(dur*FPS)
    if kind=='intro':
        IB,IC=(0.1,1.5) if NAME=='shadow' else (-0.1,1.2)
        return (f"[0:v]{base(1.0,1.1,n)},hue=s=0,eq=brightness={IB}:contrast={IC},split[a][b];"
                f"[b]scale=120:120:flags=neighbor,scale=1080:1080:flags=neighbor[p];[a][p]blend=all_mode=normal:all_opacity=0.45,vignette=PI/4,fade=in:st=0:d=0.8")
    if kind=='zoomblur':   # chroma zoom-blur transition
        return f"[0:v]{base(1.0,1.6,n)},gblur=sigma=26,rgbashift=rh=-18:bh=18,{flash(0,dur,0.15)},drawbox=x=0:y=1070:w=1080:h=10:color=0xff1f3d:t=fill"
    if kind=='glint':
        return (f"[0:v]{base(1.0,1.07,n)},{GRADE}[v];[1:v]format=rgba,fade=in:st=0.42:d=0.06:alpha=1,fade=out:st=0.5:d=0.18:alpha=1[s];"
                f"[v][s]overlay=shortest=1")
    if kind=='tilt':
        return f"[0:v]{base(1.05,1.15,n,rot=f'-0.16+0.10*t/{dur}')},tmix=frames=5,{GRADE}"
    if kind=='echo':
        return (f"[0:v]{base(1.0,1.06,n)},{GRADE},split=3[m][l][r];[l]crop=800:1080:280:0,pad=1080:1080:0:0,eq=brightness=-0.12[l2];[r]crop=800:1080:0:0,pad=1080:1080:280:0,eq=brightness=-0.12[r2];"
                f"[m][l2]blend=all_mode=lighten:all_opacity=0.7[x];[x][r2]blend=all_mode=lighten:all_opacity=0.7,drawbox=x=0:y=1070:w=1080:h=10:color=0xff1f3d:t=fill")
    if kind=='outline':
        return outline(f"[0:v]{base(1.0,1.08,n)},{GRADE},")
    if kind=='spin':
        return f"[0:v]{base(1.1,1.4,n,rot=f'1.2*(1-t/{dur})')},gblur=sigma=18,rgbashift=rh=-14:bh=14"
    if kind=='swoosh':
        return (f"[0:v]{base(1.0,1.08,n)},{GRADE}[v];[1:v]format=rgba,rotate=a='-0.8+2.4*t/{dur}':c=none:ow=1080:oh=1080,fade=out:st={dur-0.12}:d=0.12:alpha=1[s];"
                f"[v][s]overlay=shortest=1")
    if kind=='whipzoom':
        return f"[0:v]{base(1.8,2.4,n)},gblur=sigma=10:sigmaV=2,rgbashift=rh=-10:bh=10,{GRADE}"
    if kind=='card':
        return card(n,"0x3aa0ff","colorbalance=bs=0.25:bm=0.15")
    if kind=='cardflash':
        return card(n,"0xff1f3d","colorbalance=bs=0.2",pre=outline("")+",",sides=True,backlight=True)
    if kind=='leak':
        return f"[0:v]{base(1.1,1.2,n)},gblur=sigma=25,eq=brightness=0.45:saturation=0.2,{flash(0,dur,0.3)}"
    if kind=='darkblur':
        return f"[0:v]{base(1.0,1.3,n)},gblur=sigma=45,eq=brightness=-0.35,colorbalance=bs=0.2:gs=0.08,drawbox=x=0:y=1070:w=1080:h=10:color=0xff1f3d:t=fill"
    if kind=='redout':
        return f"[0:v]{base(1.1,1.2,n)},gblur=sigma=40,colorchannelmixer=rr=0.9:gg=0.2:bb=0.25,vignette=PI/3,fade=out:st=0:d={dur}"
    if kind=='black':
        return f"color=black:s=1080x1080:r=60,format=gbrp"
