import numpy as np, subprocess, math, sys
from PIL import Image, ImageDraw, ImageFilter
W=H=1080; FPS=60; NF=323; R=100.0; GAP=14.0; FOC=1400.0
spr={n:Image.open(n+'2.png') for n in ['mahoraga','sukuna','itadori','gojo']}
ORDER=['mahoraga','itadori','gojo','sukuna']
JOIN={'mahoraga':-9,'sukuna':1.17,'itadori':1.70,'gojo':2.80}
LEAVE={'mahoraga':3.30,'itadori':3.90,'sukuna':4.72,'gojo':99}
def cl(t): return min(max(t,0.0),1.0)
def eio(t,p=3):
    t=cl(t); return (2**(p-1))*t**p if t<.5 else 1-(-2*t+2)**p/2
def eout(t,p=3): return 1-(1-cl(t))**p
def lin(t): return cl(t)
def back_out(t,s=1.9):
    t=cl(t)-1; return t*t*((s+1)*t+s)+1
def scale(n,t):
    s=back_out((t-JOIN[n])/0.24) if t>JOIN[n] else 0.0
    if t>LEAVE[n]: s*=1-eio((t-LEAVE[n])/0.20,3)
    return max(0.0,s)
def layout(t):
    ws={n:scale(n,t)*(2*R+GAP) for n in ORDER}
    tot=sum(ws.values()); x=-tot/2; pos={}
    for n in ORDER: pos[n]=x+ws[n]/2; x+=ws[n]
    return pos
def focus_x(spec,t,pos):
    if spec=='center': return 0.0
    if isinstance(spec,tuple): return sum(pos[s] for s in spec)/len(spec)
    return pos[spec]
# (time, focus, screen diameter fraction, row y fraction, yaw, pitch, roll, easing into this key)
E5=lambda t:eio(t,5)
K=[(0.00,'mahoraga',.62,.40,  0,14, 0,None),
   (0.12,'mahoraga',.39,.39,  0,10, 0,eout),
   (1.12,'mahoraga',.235,.45, 3, 8, 0,lambda t:eout(t,2)),
   (1.32,'sukuna',  .35,.50,-14, 6,-2,E5),
   (1.66,'sukuna',  .37,.50, -5, 5, 0,lin),
   (1.86,('itadori','sukuna'),.42,.50, 6,4,1,E5),
   (2.24,('itadori','sukuna'),.44,.50, 2,4,0,lin),
   (2.40,'itadori', .29,.50, -9,6,-1,E5),
   (2.76,'itadori', .30,.50, -6,6, 0,lin),
   (2.98,('itadori','gojo'),.25,.57,7,8,1,E5),
   (3.46,'center',  .22,.57,  2, 8, 0,lambda t:eio(t,2)),
   (3.86,'center',  .22,.56,  0, 8, 0,lin),
   (4.08,'center',  .225,.52,-3, 8, 0,lambda t:eio(t,3)),
   (4.42,'center',  .21,.50,  3, 9, 0,lambda t:eio(t,3)),
   (4.78,'center',  .21,.50,  0, 9, 0,lin),
   (5.00,'gojo',    .36,.50, -4, 6, 0,E5),
   (5.20,'gojo',    .42,.50, -1, 5, 0,lambda t:eout(t,2)),
   (5.40,'gojo',    .35,.48,  2, 6, 0,lambda t:eio(t,3))]
def cam(t,pos):
    if t<=K[0][0]: a=b=K[0]; u=0
    else:
        a,b=K[-2],K[-1]; u=1
        for p,q in zip(K,K[1:]):
            if t<=q[0]: a,b=p,q; u=q[7]((t-p[0])/(q[0]-p[0])); break
    fa=focus_x(a[1],t,pos); fb=focus_x(b[1],t,pos)
    v=[fa+(fb-fa)*u]+[a[i]+(b[i]-a[i])*u for i in (2,3,4,5,6)]
    return v   # cx, diam, rowy, yaw, pitch, roll
GREEN=[(2.30,2.80,'itadori'),(2.84,4.55,'gojo')]
def green(n,t):
    a=0
    for s,e,m in GREEN:
        if m==n and s<t<e+0.06: a=max(a,min(1,(t-s)/0.06,(e+0.06-t)/0.06))
    return a
# toolbar sprite (flat, world scale: 1 px = 1 world unit at zoom 1)
def toolbar():
    s=2; tw,th=600*s,62*s; im=Image.new('RGBA',(tw,th),(0,0,0,0)); d=ImageDraw.Draw(im)
    ic=(200,204,210,255); cy=th//2
    def pill(x0,x1): d.rounded_rectangle((x0,4*s,x1,th-4*s),radius=14*s,fill=(14,16,19,240),outline=(48,52,58,255),width=2*s)
    pill(0,150*s); pill(160*s,480*s)
    x=30*s; d.rounded_rectangle((x-6*s,cy-14*s,x+6*s,cy+3*s),radius=6*s,fill=ic); d.arc((x-11*s,cy-7*s,x+11*s,cy+11*s),0,180,fill=ic,width=3*s)
    d.polygon([(x+20*s,cy-2*s),(x+28*s,cy-2*s),(x+24*s,cy+3*s)],fill=ic)
    x=95*s; d.rounded_rectangle((x-13*s,cy-9*s,x+7*s,cy+9*s),radius=3*s,fill=ic); d.polygon([(x+7*s,cy),(x+16*s,cy-7*s),(x+16*s,cy+7*s)],fill=ic); d.line((x-16*s,cy+12*s,x+18*s,cy-12*s),fill=(14,16,19,255),width=4*s); d.line((x-15*s,cy+11*s,x+17*s,cy-13*s),fill=ic,width=2*s)
    d.polygon([(x+26*s,cy-2*s),(x+34*s,cy-2*s),(x+30*s,cy+3*s)],fill=ic)
    x=200*s; d.rounded_rectangle((x-13*s,cy-11*s,x+13*s,cy+7*s),radius=3*s,outline=ic,width=3*s); d.line((x,cy+7*s,x,cy+13*s),fill=ic,width=3*s)
    d.polygon([(x+22*s,cy-2*s),(x+30*s,cy-2*s),(x+26*s,cy+3*s)],fill=ic)
    x=275*s
    for i in (0,1):
        for j in (0,1): d.ellipse((x-10*s+i*12*s,cy-10*s+j*12*s,x-2*s+i*12*s,cy-2*s+j*12*s),fill=ic)
    x=345*s
    for k in range(5): a=math.radians(200+k*35); d.line((x+6*s*math.cos(a),cy+6*s*math.sin(a),x+13*s*math.cos(a),cy+13*s*math.sin(a)),fill=ic,width=3*s)
    x=420*s
    for k in (-8,0,8): d.ellipse((x+k*s-2*s,cy-2*s,x+k*s+2*s,cy+2*s),fill=ic)
    x=545*s; d.rounded_rectangle((x-50*s,6*s,x+50*s,th-6*s),radius=14*s,fill=(214,38,46,255))
    d.arc((x-17*s,cy-8*s,x+17*s,cy+18*s),200,340,fill=(255,255,255,255),width=6*s)
    return im
TB=toolbar(); TBW=600.0
def tb_anim(t):  # extra world y offset and own pitch (deg)
    u=eout((t-0.22)/0.55,3); return (1-u)*260, (1-u)*72
def homography(src,dst):
    A=[];B=[]
    for (x,y),(X,Y) in zip(dst,src):
        A.append([x,y,1,0,0,0,-X*x,-X*y]); B.append(X)
        A.append([0,0,0,x,y,1,-Y*x,-Y*y]); B.append(Y)
    return np.linalg.solve(np.array(A,float),np.array(B,float))
def rot(yaw,pitch,roll):
    y,p,r=map(math.radians,(yaw,pitch,roll))
    Ry=np.array([[math.cos(y),0,math.sin(y)],[0,1,0],[-math.sin(y),0,math.cos(y)]])
    Rx=np.array([[1,0,0],[0,math.cos(p),-math.sin(p)],[0,math.sin(p),math.cos(p)]])
    Rz=np.array([[math.cos(r),-math.sin(r),0],[math.sin(r),math.cos(r),0],[0,0,1]])
    return Rz@Ry@Rx
def project(pts,M,cx,cy):
    out=[]
    for x,y in pts:
        v=M@np.array([x-cx,y-cy,0.0]); s=FOC/(FOC+v[2]); out.append((cx+v[0]*s,cy+v[1]*s))
    return out
L=1600; OFF=(L-W)//2
def scene(t):
    pos=layout(t); cx,diam,ry,yaw,pitch,roll=cam(t,pos)
    z=diam*W/(2*R)
    lay=Image.new('RGBA',(L,L),(0,0,0,0))
    rowY=OFF+ry*H
    def S(wx,wy): return (OFF+W/2+(wx-cx)*z, rowY+wy*z)
    # toolbar (world: centred on layout, 330 below the row)
    toff,tp=tb_anim(t)
    tw=int(TBW*z); th=int(TB.size[1]*tw/TB.size[0])
    if tw>8:
        tb=TB.resize((tw,th),Image.BILINEAR)
        if tp>1:
            M=rot(0,tp,0); c=[(0,0),(tw,0),(tw,th),(0,th)]
            pr=project(c,M,tw/2,th)       # hinge at bottom edge
            ys=[p[1] for p in pr]; xs=[p[0] for p in pr]
            co=homography(c,[(p[0]-min(xs)+0,p[1]-min(ys)) for p in pr])
            tb=tb.transform((int(max(xs)-min(xs))+1,int(max(ys)-min(ys))+1),Image.PERSPECTIVE,co,Image.BILINEAR)
        X,Y=S(0,330+toff)
        lay.alpha_composite(tb,(int(X-tb.size[0]/2),int(Y-tb.size[1]/2))) if 0<=int(X-tb.size[0]/2) and 0<=int(Y-tb.size[1]/2) else lay.paste(tb,(int(X-tb.size[0]/2),int(Y-tb.size[1]/2)),tb)
    for n in ORDER:
        s=scale(n,t)
        if s<=0.004: continue
        X,Y=S(pos[n],0); r=R*z*s
        if X+r<0 or X-r>L: continue
        d=max(3,int(round(2*r)))
        a=spr[n].resize((d,d),Image.LANCZOS)
        # outer soft glow
        gw=int(d*1.5); g=Image.new('RGBA',(gw,gw),(0,0,0,0))
        ImageDraw.Draw(g).ellipse(((gw-d)/2,(gw-d)/2,(gw+d)/2,(gw+d)/2),fill=(215,228,238,105))
        g=g.filter(ImageFilter.GaussianBlur(max(2,d*0.07)))
        lay.paste(g,(int(X-gw/2),int(Y-gw/2)),g)
        lay.paste(a,(int(round(X-d/2)),int(round(Y-d/2))),a)
        ga=green(n,t)*min(1,s)
        if ga>0:
            rr=r*1.035; w=max(2,int(r*0.045)); gs=int(2*rr+8*w)
            gi=Image.new('RGBA',(gs,gs),(0,0,0,0)); c=gs/2
            ImageDraw.Draw(gi).ellipse((c-rr,c-rr,c+rr,c+rr),outline=(40,230,100,int(160*ga)),width=w*3)
            gi=gi.filter(ImageFilter.GaussianBlur(w*1.3))
            ImageDraw.Draw(gi).ellipse((c-rr,c-rr,c+rr,c+rr),outline=(70,245,120,int(255*ga)),width=w)
            lay.paste(gi,(int(X-c),int(Y-c)),gi)
    # 3D camera: rotate the whole plane around the frame centre
    M=rot(yaw,pitch,roll); cxy=(OFF+W/2,rowY)
    corners=[(0,0),(L,0),(L,L),(0,L)]
    pr=project(corners,M,*cxy)
    co=homography(corners,[(p[0]-OFF,p[1]-OFF) for p in pr])
    return lay.transform((W,H),Image.PERSPECTIVE,co,Image.BICUBIC), cx*z, ry
# background
BW=W*5
yy,xx=np.mgrid[0:H,0:BW].astype(np.float32)
base=np.zeros((H,BW,3),np.float32)+np.array([0.028,0.045,0.055])
band=np.exp(-((yy-H*0.5)/(H*0.09))**2)*(0.35+0.65*np.clip(np.sin(xx/420.0)*np.sin(xx/173.0+1.3),0,1))
base+=band[...,None]*np.array([0.10,0.15,0.18])
BG=Image.fromarray((np.clip(base,0,1)*255).astype(np.uint8))
vy,vx=np.mgrid[0:H,0:W]; VIG=(1-0.6*np.clip(np.hypot(vx-W/2,(vy-H/2)*1.1)/(W*0.75),0,1)**2)[...,None].astype(np.float32)
def frame_sub(t):
    lay,camx,ry=scene(t)
    off=int(BW/2-W/2+camx*0.25)%(BW-W)
    bgc=BG.crop((off,0,off+W,H))
    sh=int((ry-0.5)*H*0.6)
    if sh: bgc=bgc.transform((W,H),Image.AFFINE,(1,0,0,0,1,-sh))
    bgc=bgc.convert('RGBA'); bgc.alpha_composite(lay)
    return np.asarray(bgc.convert('RGB'),np.float32)
def speed(t):
    a=layout(t); b=layout(t-1/FPS); ca=cam(t,a); cb=cam(t-1/FPS,b)
    za=ca[1]*W/(2*R); zb=cb[1]*W/(2*R)
    return abs(ca[0]*za-cb[0]*zb)+abs(za-zb)*300+abs(ca[3]-cb[3])*25+abs(ca[4]-cb[4])*25
out=sys.argv[1]; only=[int(x) for x in sys.argv[2:]]
p=None if only else subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r','60','-i','-',
   '-c:v','libx264','-preset','slow','-crf','14','-pix_fmt','yuv420p','-movflags','+faststart',out],stdin=subprocess.PIPE)
rng=np.random.default_rng(1)
for i in (only or range(NF)):
    t=i/FPS; n=int(min(16,max(1,math.ceil(speed(t)/5))))
    acc=sum(frame_sub(t-(k/n)*(0.5/FPS)) for k in range(n))/n
    img=Image.fromarray(np.clip(acc,0,255).astype(np.uint8))
    small=img.resize((270,270),Image.BILINEAR)
    bl=np.asarray(small,np.float32); bl=np.clip(bl-175,0,255)*1.3
    bloom=np.asarray(Image.fromarray(bl.astype(np.uint8)).filter(ImageFilter.GaussianBlur(9)).resize((W,H),Image.BILINEAR),np.float32)
    a=(acc+bloom*0.55)*VIG
    a*=0.15+0.85*eout(t/0.15,2)
    a+=rng.normal(0,2.0,(H,W,1))
    fr=np.clip(a,0,255).astype(np.uint8)
    if only: Image.fromarray(fr).save(f'p{i}.jpg')
    else: p.stdin.write(fr.tobytes())
if p: p.stdin.close(); p.wait()
