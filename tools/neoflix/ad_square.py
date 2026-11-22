import numpy as np, cv2, math, subprocess, sys, glob
from PIL import Image, ImageDraw, ImageFont, ImageFilter
W=H=1080; FPS=60; DUR=14.0; NF=int(DUR*FPS); B=0.5
FI='/usr/share/fonts/opentype/inter/InterDisplay-Black.otf'
FO='/home/user/montage/fonts/Oswald-Bold-latin.ttf'
PURPLE=np.array([0.66,0.33,0.97]); MAG=np.array([1.0,0.24,0.96]); VIO=np.array([0.45,0.2,1.0])
def cl(x): return min(max(x,0.0),1.0)
def eo(x,p=3): x=cl(x); return 1-(1-x)**p
def eio(x,p=3): x=cl(x); return (2**(p-1))*x**p if x<.5 else 1-(-2*x+2)**p/2
def back(x,s=1.7): x=cl(x)-1; return x*x*((s+1)*x+s)+1
# ---------- assets ----------
NAMES=['jjk','solo','demon','opm','eminence','ragna','lom','prince']
def card_img(p):
    im=Image.open(p).convert('RGB'); w,h=im.size; ar=0.75
    if w/h>ar: nw=int(h*ar); im=im.crop(((w-nw)//2,0,(w-nw)//2+nw,h))
    else: nh=int(w/ar); im=im.crop((0,(h-nh)//2,w,(h-nh)//2+nh))
    im=im.resize((480,640),Image.LANCZOS)
    a=np.asarray(im).astype(np.float32)/255
    m=np.zeros((640,480),np.float32); cv2.rectangle(m,(0,0),(479,639),1,-1)
    m=cv2.GaussianBlur(m,(0,0),0.8)
    # rounded corners
    r=26; mm=np.ones((640,480),np.float32)
    for cx,cy in [(r,r),(479-r,r),(r,639-r),(479-r,639-r)]:
        yy,xx=np.mgrid[0:640,0:480]
        sel=((xx<r)|(xx>479-r))&((yy<r)|(yy>639-r))
    yy,xx=np.mgrid[0:640,0:480]
    dx=np.maximum(np.maximum(r-xx,xx-(479-r)),0); dy=np.maximum(np.maximum(r-yy,yy-(639-r)),0)
    mm=np.clip(r-np.hypot(dx,dy)+0.5,0,1)
    return np.dstack([a,mm])
CARDS=[card_img(f'posters/{n}.png') for n in NAMES]
def font(sz,f=FI): return ImageFont.truetype(f,sz)
_tc={}
def text_rgba(s,sz,fill=(255,255,255),grad=None,f=FI,track=0,stroke=0):
    key=(s,sz,fill,grad,f,track,stroke)
    if key in _tc: return _tc[key]
    ft=font(sz,f)
    # measure with tracking
    ws=[ft.getbbox(ch)[2]-ft.getbbox(ch)[0] if ch!=' ' else sz*0.28 for ch in s]
    adv=[ft.getlength(ch) for ch in s]
    tw=int(sum(adv)+track*(len(s)-1))+40; th=int(sz*1.35)+40
    im=Image.new('L',(tw,th),0); d=ImageDraw.Draw(im); x=20
    for ch,a in zip(s,adv): d.text((x,20),ch,font=ft,fill=255); x+=a+track
    m=np.asarray(im).astype(np.float32)/255
    ys,xs=np.where(m>0.01); m=m[max(0,ys.min()-6):ys.max()+7, max(0,xs.min()-6):xs.max()+7]
    h,w=m.shape
    if grad is not None:
        c0,c1=np.array(grad[0])/255,np.array(grad[1])/255
        g=np.linspace(0,1,w)[None,:,None]; col=c0*(1-g)+c1*g; col=np.broadcast_to(col,(h,w,3))
    else: col=np.broadcast_to(np.array(fill)/255,(h,w,3))
    out=np.dstack([col,m]).astype(np.float32); _tc[key]=out; return out
def blit(dst,src,x,y,alpha=1.0,scale=1.0,add=False):
    if scale!=1.0:
        nh,nw=max(1,int(src.shape[0]*scale)),max(1,int(src.shape[1]*scale))
        src=cv2.resize(src,(nw,nh),interpolation=cv2.INTER_LINEAR)
    h,w=src.shape[:2]; x0=int(round(x-w/2)); y0=int(round(y-h/2))
    X0,Y0=max(0,x0),max(0,y0); X1,Y1=min(W,x0+w),min(H,y0+h)
    if X1<=X0 or Y1<=Y0: return
    s=src[Y0-y0:Y1-y0,X0-x0:X1-x0]; a=s[...,3:4]*alpha
    if add: dst[Y0:Y1,X0:X1]+=s[...,:3]*a
    else: dst[Y0:Y1,X0:X1]=dst[Y0:Y1,X0:X1]*(1-a)+s[...,:3]*a
def glow_text(dst,s,sz,x,y,alpha=1.0,scale=1.0,grad=None,fill=(255,255,255),gcol=PURPLE,gs=18,gi=1.0,f=FI,track=0):
    t=text_rgba(s,sz,fill,grad,f,track)
    if alpha<=0: return
    g=t.copy(); g[...,:3]=gcol; g[...,3]=cv2.GaussianBlur(t[...,3],(0,0),gs)
    pad=gs*3
    g=cv2.copyMakeBorder(g,pad,pad,pad,pad,cv2.BORDER_CONSTANT,value=0); g[...,3]=cv2.GaussianBlur(cv2.copyMakeBorder(t[...,3],pad,pad,pad,pad,cv2.BORDER_CONSTANT,value=0),(0,0),gs)
    blit(dst,g,x,y,alpha*gi*(0.55 if grad is not None else 0.9),scale,add=True)
    blit(dst,t,x,y,alpha,scale)
# ---------- 3D ----------
FOC=1100.0
def proj(p,cam):
    x,y,z=p[0]-cam[0],p[1]-cam[1],p[2]-cam[2]
    if z<20: return None
    return (W/2+FOC*x/z, H/2+FOC*y/z, z)
def rotY(v,a): c,s=math.cos(a),math.sin(a); return np.array([c*v[0]+s*v[2],v[1],-s*v[0]+c*v[2]])
def rotX(v,a): c,s=math.cos(a),math.sin(a); return np.array([v[0],c*v[1]-s*v[2],s*v[1]+c*v[2]])
def draw_card(dst,img,center,ry,rx,size,cam,bright=1.0,border=0.0,alpha=1.0):
    w,h=size; cs=[(-w/2,-h/2),(w/2,-h/2),(w/2,h/2),(-w/2,h/2)]
    pts=[]
    for x,y in cs:
        v=rotY(rotX(np.array([x,y,0.0]),rx),ry)+center; p=proj(v,cam)
        if p is None: return
        pts.append(p[:2])
    pts=np.float32(pts); src=np.float32([[0,0],[479,0],[479,639],[0,639]])
    M=cv2.getPerspectiveTransform(src,pts)
    xs,ys=pts[:,0],pts[:,1]; x0,y0=int(max(0,xs.min()-30)),int(max(0,ys.min()-30)); x1,y1=int(min(W,xs.max()+30)),int(min(H,ys.max()+30))
    if x1<=x0 or y1<=y0: return
    T=np.array([[1,0,-x0],[0,1,-y0],[0,0,1]])@M
    wp=cv2.warpPerspective(img,T,(x1-x0,y1-y0),flags=cv2.INTER_LINEAR,borderValue=0)
    if border>0:
        e=cv2.dilate(wp[...,3],np.ones((5,5),np.uint8))-cv2.erode(wp[...,3],np.ones((3,3),np.uint8))
        gl=cv2.GaussianBlur(np.clip(e,0,1),(0,0),9)*border
        dst[y0:y1,x0:x1]+= (gl[...,None]*MAG*1.5+np.clip(e,0,1)[...,None]*border*np.array([1,0.75,1]))
    a=wp[...,3:4]*alpha
    dst[y0:y1,x0:x1]=dst[y0:y1,x0:x1]*(1-a)+wp[...,:3]*bright*a
# ---------- background ----------
yy,xx=np.mgrid[0:H,0:W].astype(np.float32)
BG=np.zeros((H,W,3),np.float32)+np.array([0.02,0.01,0.04])
BG+=np.exp(-(((xx-W/2)/700)**2+((yy-H*0.42)/520)**2))[...,None]*np.array([0.10,0.03,0.18])
VIG=(1-0.55*np.clip(np.hypot(xx-W/2,yy-H/2)/(W*0.75),0,1)**2)[...,None]
def grid_floor(dst,t,cam,inten=1.0,horizon_y=0.0):
    layer=np.zeros((H,W),np.float32); fy=330.0
    sp=160; off=(t*420)%sp
    for i in range(-14,15):
        a=proj((i*sp,fy,200),cam); b=proj((i*sp,fy,6000),cam)
        if a and b: cv2.line(layer,(int(a[0]),int(a[1])),(int(b[0]),int(b[1])),1.0,2,cv2.LINE_AA)
    for k in range(40):
        z=200+k*sp-off
        if z<220: continue
        a=proj((-3000,fy,z),cam); b=proj((3000,fy,z),cam)
        if a and b:
            fade=math.exp(-(z-200)/2600)
            cv2.line(layer,(int(a[0]),int(a[1])),(int(b[0]),int(b[1])),fade,2,cv2.LINE_AA)
    g=cv2.GaussianBlur(layer,(0,0),6)
    dst+= (layer[...,None]*0.55+g[...,None]*0.9)*MAG*0.55*inten
    # horizon glow
    hp=proj((0,fy,6000),cam)
    if hp: dst+=np.exp(-((yy-hp[1])/40)**2)[...,None]*VIO*0.35*inten
# ---------- UI bits ----------
def pill(w,h,c0,c1,r=None):
    r=r or h//2; im=np.zeros((h,w,4),np.float32)
    m=np.zeros((h,w),np.float32); cv2.rectangle(m,(r,0),(w-r,h-1),1,-1); cv2.circle(m,(r,h//2),r,1,-1,cv2.LINE_AA); cv2.circle(m,(w-r,h//2),r,1,-1,cv2.LINE_AA)
    g=np.linspace(0,1,w)[None,:,None]; im[...,:3]=np.array(c0)*(1-g)+np.array(c1)*g; im[...,3]=m; return im
def outline_pill(w,h,col,th=3):
    im=np.zeros((h,w,4),np.float32); m=np.zeros((h,w),np.float32); r=h//2
    cv2.rectangle(m,(r,1),(w-r,h-2),1,-1); cv2.circle(m,(r,h//2),r-1,1,-1,cv2.LINE_AA); cv2.circle(m,(w-r,h//2),r-1,1,-1,cv2.LINE_AA)
    inner=cv2.erode(m,np.ones((th*2+1,th*2+1),np.uint8))
    im[...,:3]=col; im[...,3]=np.clip(m-inner,0,1)+inner*0.18; return im
def glow_img(dst,img,x,y,alpha=1.0,scale=1.0,gcol=MAG,gs=16,gi=1.0):
    pad=gs*3; a=cv2.copyMakeBorder(img[...,3],pad,pad,pad,pad,cv2.BORDER_CONSTANT,value=0)
    g=np.zeros(a.shape+(4,),np.float32); g[...,:3]=gcol; g[...,3]=cv2.GaussianBlur(a,(0,0),gs)
    blit(dst,g,x,y,alpha*gi,scale,add=True); blit(dst,img,x,y,alpha,scale)
def logo(dst,t0,t,cx,cy,sc=1.0):
    u=t-t0
    if u<0: return
    # crescent C drawn as arc
    R=int(78*sc); th=int(22*sc); layer=np.zeros((H,W),np.float32)
    ang=360*eo(u/0.45,3)
    cv2.ellipse(layer,(int(cx-200*sc),int(cy)),(R,R),0,40,40+ang*0.78,1,th,cv2.LINE_AA)
    # inner crescent fill
    if u>0.35:
        m=np.zeros((H,W),np.float32); cv2.circle(m,(int(cx-200*sc),int(cy)),int(R*0.62),1,-1,cv2.LINE_AA); cv2.circle(m,(int(cx-200*sc+R*0.38),int(cy-R*0.08)),int(R*0.55),0,-1,cv2.LINE_AA)
        layer=np.maximum(layer,m*eo((u-0.35)/0.2))
    gl=cv2.GaussianBlur(layer,(0,0),14*sc)
    dst+=gl[...,None]*MAG*1.6+layer[...,None]*np.array([1.0,0.55,1.0])
    # NEOFLIX letters flicker on
    word='NEOFLIX'; ft=FO; sz=int(150*sc)
    x=cx-110*sc
    full=text_rgba(word,sz,(255,236,255),None,ft,int(6*sc))
    flick=[0.20,0.27,0.31,0.38,0.42,0.47,0.52]
    # draw letter by letter for flicker
    adv=[font(sz,ft).getlength(c)+6*sc for c in word]; xx_=x
    for i,c in enumerate(word):
        k=u-flick[i]
        on=0 if k<0 else (1 if k>0.12 else (1 if int(k*60)%3!=1 else 0.25))
        if on>0: glow_text(dst,c,sz,xx_+adv[i]/2,cy,on,1.0,None,(255,236,255),PURPLE*1.1+MAG*0.3,int(16*sc),1.2,ft)
        xx_+=adv[i]
# ---------- scenes ----------
def chrom(img,amt):
    if amt<0.5: return img
    o=int(amt); out=img.copy(); out[:,:,0]=np.roll(img[:,:,0],o,1); out[:,:,2]=np.roll(img[:,:,2],-o,1); return out
POLL=['Магическая битва','Поднятие уровня','Клинок, рассекающий демонов']
def render(t):
    f=BG.copy(); shake=(0,0); ca=0; flash=0
    cam=np.array([0.0,0.0,0.0])
    if t<2.0:
        cam=np.array([0,-40+30*t,-200*eo(t/2)])
        grid_floor(f,t,cam,eo(t/0.6))
        u=t
        a1=eo((u-0.15)/0.35); glow_text(f,'ТВОИ ЛЮБИМЫЕ',70,W/2,410-30*(1-a1),a1,1.0,None,(235,225,255),PURPLE,14,0.8,track=6)
        a2=back((u-0.45)/0.4); 
        if a2>0: glow_text(f,'АНИМЕ',230,W/2,560,cl(a2*1.5),0.6+0.4*a2,((255,90,240),(150,90,255)),None,MAG,26,1.3,track=8)
        # zoom punch into drop
        z=eio((t-1.75)/0.25,3)
        if z>0:
            M=cv2.getRotationMatrix2D((W/2,H/2),0,1+z*1.8); f=cv2.warpAffine(f,M,(W,H)); flash=z**2*0.9
        ca=6*z
    elif t<6.5:
        u=t-2.0; k=int(u//B); ph=(u%B)/B; e=eo(ph/0.55,4)
        idx=k+e; n=len(CARDS); R=650
        cam=np.array([0,-60,-150+40*math.sin(u*0.8)])
        grid_floor(f,t,cam,0.8)
        ctr=np.array([0,-80,1500])
        order=[]
        for i in range(n):
            a=2*math.pi*(i-idx)/n
            pos=ctr+np.array([R*math.sin(a),0,-R*math.cos(a)])
            order.append((pos[2],i,a,pos))
        for z,i,a,pos in sorted(order,key=lambda o:-o[0]):
            front=math.cos(a); br=0.25+0.75*cl((front+0.3)/1.3)
            sz=(420,560) if front<0.95 else (420*(1+0.06*front),560*(1+0.06*front))
            draw_card(f,CARDS[i],pos,a,0.0,sz,cam,br,border=cl((front-0.85)/0.15)*1.0)
        # reflection-ish glow under carousel
        # captions
        def cap(txt,t0,t1,y=870,sz=74,grad=None):
            a=eo((t-t0)/0.2)*(1-eo((t-t1+0.12)/0.12))
            if a>0: glow_text(f,txt,sz,W/2,y+20*(1-eo((t-t0)/0.25)),a,1.0,grad,(255,255,255),PURPLE,14,0.9,track=3)
            return a
        cap('В ЛУЧШЕМ КАЧЕСТВЕ',2.05,3.5)
        if 2.55<t<3.5:
            s=back((t-2.55)/0.3); a=1-eo((t-3.38)/0.12)
            p=pill(380,78,(1.0,0.24,0.96),(0.55,0.3,1.0)); glow_img(f,p,W/2,975,a,max(0.01,s),MAG,18,0.7)
            blit(f,text_rgba('1080p FULL HD',44,(255,255,255)),W/2,975,a,max(0.01,s))
        cap('С ЛУЧШЕЙ ОЗВУЧКОЙ',3.55,5.0)
        for j,(nm,t0) in enumerate([('AniLibria',3.75),('AniStar',4.05),('Anidub',4.35)]):
            if t0<t<5.0:
                s=back((t-t0)/0.28); a=1-eo((t-4.88)/0.12); x=W/2+(j-1)*300
                glow_img(f,outline_pill(270,72,np.array([1.0,0.7,1.0])),x,975,a,max(0.01,s),MAG,12,0.6)
                blit(f,text_rgba(nm,40,(255,255,255)),x,975,a,max(0.01,s))
        if 5.05<t<6.5:
            a=eo((t-5.05)/0.15)*(1-eo((t-6.38)/0.12))
            v=int(1100*eo((t-5.1)/0.8,3))
            glow_text(f,f'{v}+',150,W/2,895,a,1.0,((255,90,240),(150,90,255)),None,MAG,22,1.2,track=4)
            glow_text(f,'СЕРИЙ НА КАНАЛЕ',50,W/2,1005,a,1.0,None,(255,255,255),PURPLE,12,0.7,track=6)
        # whoosh blur at beat change
        if ph<0.25 and u>0.1:
            k_=int(30*(1-ph/0.25)); 
            if k_>2:
                ker=np.zeros((1,k_),np.float32); ker[:]=1/k_
                top=f[:780].copy(); f[:780]=cv2.filter2D(top,-1,ker)*0.6+top*0.4
        if t<2.12: flash=max(flash,0.9*(1-(t-2.0)/0.12))
    elif t<9.0:
        u=t-6.5
        cam=np.array([-260+520*eio(u/2.5,2),-120,-100])
        # wall of posters on tilted plane
        rx=math.radians(18); ry=math.radians(-22+10*u/2.5)
        base=np.array([0,-170,1700])
        cols,rows=7,3; cw,chh=330,440
        for r in range(rows):
            for c in range(cols):
                lx=(c-(cols-1)/2)*(cw+30); ly=(r-(rows-1)/2)*(chh+30)
                v=rotY(rotX(np.array([lx,ly,0.0]),rx),ry)+base
                appear=back((u-0.05*(r*cols+c)%0.7)/0.35)
                if appear<=0.01: continue
                draw_card(f,CARDS[(r*3+c)%len(CARDS)],v,ry,rx,(cw*appear,chh*appear),cam,0.7,0.0)
        f*=0.5
        f[:330]*=np.linspace(0.35,1,330)[:,None,None]
        # poll card
        a=eo((u-0.15)/0.3)*(1-eo((t-8.85)/0.15))
        if a>0:
            pw,ph_=760,330; card=np.zeros((ph_,pw,4),np.float32); m=np.zeros((ph_,pw),np.float32)
            cv2.rectangle(m,(30,0),(pw-30,ph_-1),1,-1); cv2.rectangle(m,(0,30),(pw-1,ph_-30),1,-1)
            for cx_,cy_ in [(30,30),(pw-30,30),(30,ph_-30),(pw-30,ph_-30)]: cv2.circle(m,(cx_,cy_),30,1,-1,cv2.LINE_AA)
            card[...,:3]=np.array([0.08,0.04,0.14]); card[...,3]=m*0.9
            yc=820+40*(1-eo((u-0.15)/0.3))
            glow_img(f,card,W/2,yc,a,1.0,VIO,20,0.5)
            blit(f,text_rgba('ЧТО СМОТРИМ ДАЛЬШЕ?',40,(255,255,255)),W/2,yc-118,a)
            for i,nm in enumerate(POLL):
                yb=yc-45+i*78; fill=eo((u-0.5-0.25*i)/0.6)*[0.9,0.62,0.45][i]
                bg=pill(660,58,(0.18,0.12,0.26),(0.18,0.12,0.26)); blit(f,bg,W/2,yb,a*0.9)
                fw=max(58,int(660*fill)); bar=pill(fw,58,(1.0,0.24,0.96),(0.55,0.3,1.0))
                blit(f,bar,W/2-330+fw/2,yb,a*(0.55 if i else 0.85))
                tt=text_rgba(nm,32,(255,255,255)); blit(f,tt,W/2-330+24+tt.shape[1]/2,yb,a)
                if i==0 and u>1.4:
                    ck=text_rgba('✓',40,(255,255,255),f='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'); blit(f,ck,W/2+300,yb,a*eo((u-1.4)/0.2),back((u-1.4)/0.3))
        cap_a=eo((u-0.05)/0.2)*(1-eo((t-8.85)/0.15))
        glow_text(f,'ТЫ ВЫБИРАЕШЬ НОВИНКИ',66,W/2,200,cap_a,1.0,((255,90,240),(170,110,255)),None,MAG,16,1.0,track=3)
        if t<6.62: flash=max(flash,0.5*(1-(t-6.5)/0.12))
    elif t<10.5:
        u=t-9.0
        # radial burst rays
        ang=np.arctan2(yy-H/2,xx-W/2); rays=(0.5+0.5*np.cos(ang*14+u*3))**6
        rad=np.exp(-np.hypot(xx-W/2,yy-H/2)/500)
        f+=(rays*rad)[...,None]*MAG*0.35*eo(u/0.2)
        # flying mini posters outward
        for i in range(10):
            a_=i*2*math.pi/10+0.3; d=200+900*eo(u/1.4,2); 
            pos=np.array([math.cos(a_)*d*0.9,math.sin(a_)*d*0.9,900-500*eo(u/1.4,2)])
            draw_card(f,CARDS[i%8],pos,0.4*math.sin(a_),0.3*math.cos(a_),(200,266),np.zeros(3),0.55*(1-eo((u-0.9)/0.5)),0)
        s1=back(u/0.22,2.5); 
        glow_text(f,'ВСЁ В ОДНОМ',118,W/2,460,cl(u/0.05),1.6-0.6*eo(u/0.18),None,(255,255,255),PURPLE,18,1.0,track=4)
        if u>0.45:
            glow_text(f,'МЕСТЕ',210,W/2,640,cl((u-0.45)/0.05),1.6-0.6*eo((u-0.45)/0.18),((255,90,240),(150,90,255)),None,MAG,28,1.4,track=10)
        for tt in (0.0,0.45):
            k=u-tt
            if 0<=k<0.25:
                amp=(1-k/0.25)*22; shake=(amp*math.sin(k*90),amp*math.cos(k*77)); ca=max(ca,amp*0.6)
                flash=max(flash,0.55*(1-k/0.1)) if k<0.1 else flash
        if t>10.35: flash=max(flash,(t-10.35)/0.15*0.8)
    else:
        u=t-10.5
        cam=np.array([0,-60,-120+60*u/3.5])
        grid_floor(f,t,cam,eo(u/0.4))
        # side posters floating
        for j,(x,ii) in enumerate([(-560,0),(560,2),(-760,3),(760,7)]):
            pos=np.array([x,-120+30*math.sin(u*1.5+j),1500+300*(j>1)])
            draw_card(f,CARDS[ii],pos,(0.7 if x<0 else -0.7)+0.1*math.sin(u+j),0.0,(380,506),cam,0.45*eo(u/0.5),0.3)
        logo(f,10.5,t,W/2,430,1.0)
        a=eo((u-0.75)/0.3)
        if a>0: glow_text(f,'|  ANIME',64,W/2+140,555,a,1.0,None,(230,215,255),PURPLE,12,0.8,FO,track=10)
        if u>1.45:
            s=back((u-1.45)/0.35); pulse=1+0.04*math.sin((u-1.45)*2*math.pi*2)*cl((u-1.9)/0.2)
            p=pill(560,112,(1.0,0.24,0.96),(0.5,0.3,1.0)); glow_img(f,p,W/2,760,1.0,max(0.01,s*pulse),MAG,26,0.9)
            blit(f,text_rgba('ПОДПИСАТЬСЯ',54,(255,255,255),track=4),W/2,760,1.0,max(0.01,s*pulse))
        a2=eo((u-1.85)/0.3)
        if a2>0: glow_text(f,'Аниме, выбранное зрителями',40,W/2,890,a2,1.0,None,(220,210,240),PURPLE,10,0.6)
        if t<10.62: flash=max(flash,0.8*(1-(t-10.5)/0.12))
        if t>13.55: f*=1-eo((t-13.55)/0.45)
    if shake!=(0,0):
        M=np.float32([[1,0,shake[0]],[0,1,shake[1]]]); f=cv2.warpAffine(f,M,(W,H),borderMode=cv2.BORDER_REFLECT)
    f=f*VIG
    # bloom
    sm=cv2.resize(np.clip(f-0.75,0,None),(270,270)); sm=cv2.GaussianBlur(sm,(0,0),6); f+=cv2.resize(sm,(W,H))*0.6
    f=chrom(f,ca)
    if flash>0: f=f*(1-flash)+np.array([1.0,0.85,1.0])*flash
    return f
only=[float(a) for a in sys.argv[2:]]
if only:
    for t in only: cv2.imwrite(f'p_{t:.2f}.jpg',(np.clip(render(t),0,1)[...,::-1]*255).astype(np.uint8))
    sys.exit()
p=subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s','1080x1080','-r','60','-i','-','-i','mix.wav',
  '-c:v','libx264','-preset','slow','-b:v','5200k','-maxrate','6500k','-bufsize','10M','-pix_fmt','yuv420p','-c:a','aac','-b:a','160k','-shortest','-movflags','+faststart',sys.argv[1]],stdin=subprocess.PIPE)
for i in range(NF):
    p.stdin.write((np.clip(render(i/FPS),0,1)*255).astype(np.uint8).tobytes())
p.stdin.close(); p.wait()
