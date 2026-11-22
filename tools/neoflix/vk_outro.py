import numpy as np, cv2, math, subprocess, sys
sys.path.insert(0,'.')
from tl3 import *
from PIL import Image, ImageDraw, ImageFont
W,H=1920,1080; FPS=60; NF=int(DUR*FPS)
FI='/usr/share/fonts/opentype/inter/InterDisplay-Black.otf'; FB='/usr/share/fonts/opentype/inter/InterDisplay-Bold.otf'
FO='/home/user/montage/fonts/Oswald-Bold-latin.ttf'
PURPLE=np.array([0.66,0.33,0.97]); MAG=np.array([1.0,0.24,0.96]); VIO=np.array([0.45,0.2,1.0])
def cl(x): return min(max(x,0.0),1.0)
def eo(x,p=3): x=cl(x); return 1-(1-x)**p
def eio(x,p=3): x=cl(x); return (2**(p-1))*x**p if x<.5 else 1-(-2*x+2)**p/2
def back(x,s=1.7): x=cl(x)-1; return x*x*((s+1)*x+s)+1
_fc={}
def font(sz,f=FI):
    if (sz,f) not in _fc: _fc[(sz,f)]=ImageFont.truetype(f,sz)
    return _fc[(sz,f)]
_tc={}
def text_rgba(s,sz,fill=(255,255,255),f=FI):
    key=(s,sz,fill,f)
    if key in _tc: return _tc[key]
    ft=font(sz,f); w=int(ft.getlength(s))+40; h=int(sz*1.4)+40
    im=Image.new('L',(w,h),0); ImageDraw.Draw(im).text((20,20),s,font=ft,fill=255)
    m=np.asarray(im).astype(np.float32)/255; ys,xs=np.where(m>0.01)
    m=m[ys.min()-4:ys.max()+5, xs.min()-4:xs.max()+5]
    out=np.dstack([np.broadcast_to(np.array(fill)/255,m.shape+(3,)),m]).astype(np.float32); _tc[key]=out; return out
def blit(dst,src,x,y,alpha=1.0,scale=1.0,add=False):
    if alpha<=0: return
    if abs(scale-1)>1e-3:
        nh,nw=max(1,int(src.shape[0]*scale)),max(1,int(src.shape[1]*scale)); src=cv2.resize(src,(nw,nh),interpolation=cv2.INTER_LINEAR)
    h,w=src.shape[:2]; x0=int(round(x-w/2)); y0=int(round(y-h/2))
    X0,Y0=max(0,x0),max(0,y0); X1,Y1=min(W,x0+w),min(H,y0+h)
    if X1<=X0 or Y1<=Y0: return
    s=src[Y0-y0:Y1-y0,X0-x0:X1-x0]; a=s[...,3:4]*alpha
    if add: dst[Y0:Y1,X0:X1]+=s[...,:3]*a
    else: dst[Y0:Y1,X0:X1]=dst[Y0:Y1,X0:X1]*(1-a)+s[...,:3]*a
def rrect(w,h,r,c0,c1=None,alpha=1.0):
    m=np.zeros((h,w),np.float32); r=min(r,h//2,w//2)
    cv2.rectangle(m,(r,0),(w-1-r,h-1),1,-1); cv2.rectangle(m,(0,r),(w-1,h-1-r),1,-1)
    for cx,cy in [(r,r),(w-1-r,r),(r,h-1-r),(w-1-r,h-1-r)]: cv2.circle(m,(cx,cy),r,1,-1,cv2.LINE_AA)
    c1=c0 if c1 is None else c1; g=np.linspace(0,1,w)[None,:,None]
    col=np.array(c0)*(1-g)+np.array(c1)*g; return np.dstack([np.broadcast_to(col,(h,w,3)),m*alpha]).astype(np.float32)
def glow(dst,img,x,y,alpha,scale,col,gs,gi):
    pad=gs*3; a=cv2.copyMakeBorder(img[...,3],pad,pad,pad,pad,cv2.BORDER_CONSTANT,value=0)
    g=np.zeros(a.shape+(4,),np.float32); g[...,:3]=col; g[...,3]=cv2.GaussianBlur(a,(0,0),gs)
    blit(dst,g,x,y,alpha*gi,scale,add=True)
# word with optional plate
def word_img(w,sz,plated):
    t=text_rgba(w,sz)
    if not plated: return t
    ph,pw=int(t.shape[0]+sz*0.32),int(t.shape[1]+sz*0.5)
    p=rrect(pw,ph,int(sz*0.16),(1.0,0.24,0.96),(0.55,0.28,1.0))
    blit_into=p.copy(); y0=(ph-t.shape[0])//2; x0=(pw-t.shape[1])//2
    a=t[...,3:4]; blit_into[y0:y0+t.shape[0],x0:x0+t.shape[1],:3]=blit_into[y0:y0+t.shape[0],x0:x0+t.shape[1],:3]*(1-a)+a
    return blit_into
def caption(f,t,g):
    t0,t1,pos,sz,words=g
    if not (t0<=t<t1+0.15): return 0
    out=1-eo((t-t1)/0.15)
    imgs=[(tt,word_img(w,sz,pl),pl) for tt,w,pl in words]
    gap=sz*0.28
    if pos=='c' and len(words)>=3: lines=[imgs[:2],imgs[2:]]
    elif pos=='c' and len(words)==2 and sz>=150: lines=[imgs[:1],imgs[1:]]
    else: lines=[imgs]
    lh=sz*1.35; ytop=(H/2-(len(lines)-1)*lh/2) if pos=='c' else H-95-(len(lines)-1)*lh
    for li,line in enumerate(lines):
        tw=sum(i.shape[1] for _,i,_ in line)+gap*(len(line)-1); x=W/2-tw/2; y=ytop+li*lh
        for tt,im,pl in line:
            k=t-tt
            if k>=0:
                s=1+0.35*(1-eo(k/0.14)); a=cl(k/0.06)*out
                if pl: glow(f,im,x+im.shape[1]/2,y,a,s,MAG,22,0.8)
                blit(f,im,x+im.shape[1]/2,y,a,s)
            x+=im.shape[1]+gap
    return 1

# ---------- phone with live screen ----------
from PIL import Image as _I
FEED=np.asarray(_I.open('feed.png').convert('RGB')).astype(np.float32)/255
HEAD=FEED[:400]; FEEDB=FEED
PW,PH=640,1340; SW,SH=PW-56,PH-56
def phone_shell():
    img=np.zeros((PH,PW,4),np.float32)
    img[:]=rrect(PW,PH,96,(0.55,0.56,0.6),(0.88,0.89,0.92))
    inner=rrect(PW-24,PH-24,84,(0.02,0.02,0.03)); r=img[12:PH-12,12:PW-12]; a=inner[...,3:4]; r[...,:3]=r[...,:3]*(1-a)+inner[...,:3]*a
    return img
SHELL=phone_shell(); SMASK=rrect(SW,SH,70,(1,1,1))[...,3:4]
def screen_img(top):
    vh=int(1080*SH/SW); top=int(top)
    can=np.zeros((vh,1080,3),np.float32); can[:400]=HEAD
    part=FEEDB[top:top+vh-400]; can[400:400+len(part)]=part
    return cv2.resize(can,(SW,SH),interpolation=cv2.INTER_AREA)
def phone_tex(top):
    img=SHELL.copy(); sc=screen_img(top); r=img[28:PH-28,28:PW-28]
    r[...,:3]=r[...,:3]*(1-SMASK)+sc*SMASK
    isl=rrect(190,52,26,(0,0,0)); x0=(PW-190)//2; a=isl[...,3:4]; img[40:92,x0:x0+190,:3]*=(1-a)
    return img
def feed_top(t):
    top=STOPS[0][1]
    for (t0,v0),(t1,v1) in zip(STOPS,STOPS[1:]):
        if t>=t1: top=v1
        elif t>=t1-0.0 and False: pass
    for (t0,v0),(t1,v1) in zip(STOPS,STOPS[1:]):
        if t1<=t<t1+0.32: top=v0+(v1-v0)*eio((t-t1)/0.32,3)
    return top
FOC=1500.0
def rotY(v,a): c,s=math.cos(a),math.sin(a); return np.array([c*v[0]+s*v[2],v[1],-s*v[0]+c*v[2]])
def rotX(v,a): c,s=math.cos(a),math.sin(a); return np.array([v[0],c*v[1]-s*v[2],s*v[1]+c*v[2]])
def rotZ(v,a): c,s=math.cos(a),math.sin(a); return np.array([c*v[0]-s*v[1],s*v[0]+c*v[1],v[2]])
def draw_obj(f,img,center,ry,rx,rz,scale,spec=0.0):
    h,w=img.shape[:2]; cs=[(-w/2,-h/2),(w/2,-h/2),(w/2,h/2),(-w/2,h/2)]; pts=[]
    for x,y in cs:
        v=rotZ(rotY(rotX(np.array([x*scale,y*scale,0.0]),rx),ry),rz)+center
        if v[2]<50: return
        pts.append((W/2+FOC*v[0]/v[2],H/2+FOC*v[1]/v[2]))
    pts=np.float32(pts); M=cv2.getPerspectiveTransform(np.float32([[0,0],[w-1,0],[w-1,h-1],[0,h-1]]),pts)
    x0,y0=int(max(0,pts[:,0].min()-40)),int(max(0,pts[:,1].min()-40)); x1,y1=int(min(W,pts[:,0].max()+40)),int(min(H,pts[:,1].max()+40))
    if x1<=x0 or y1<=y0: return
    T=np.array([[1,0,-x0],[0,1,-y0],[0,0,1]])@M
    wp=cv2.warpPerspective(img,T,(x1-x0,y1-y0),flags=cv2.INTER_LINEAR,borderValue=0)
    # shadow + glow
    sh=cv2.GaussianBlur(wp[...,3],(0,0),30)
    f[y0:y1,x0:x1]*= (1-0.5*sh)[...,None]
    f[y0:y1,x0:x1]+= sh[...,None]*VIO*0.35
    a=wp[...,3:4]; col=wp[...,:3]
    if spec>0:  # moving specular band
        hh,ww=col.shape[:2]; yy,xx=np.mgrid[0:hh,0:ww]
        band=np.exp(-(((xx+yy*0.5)/max(ww,1)-spec)*6)**2)*0.35
        col=np.clip(col+band[...,None],0,1)
    f[y0:y1,x0:x1]=f[y0:y1,x0:x1]*(1-a)+col*a

def phone_state(t):
    if t<PHONE_IN or t>DIVE[1]: return None
    u=t-PHONE_IN; ent=eo(u/0.55,4)
    ry=(1-ent)*2.2-0.18*ent+0.06*math.sin(u*1.2)*ent; rx=(1-ent)*0.4+0.05; rz=(1-ent)*-0.3
    z=2600-1000*ent; y=500*(1-ent)-5; x=150*ent; s=0.72
    if t>DIVE[0]:
        k=eio((t-DIVE[0])/(DIVE[1]-DIVE[0]),3)
        ry*=1-k; rx*=1-k; x*=1-k; z=1600-1000*k; y=-10*(1-k)+60*k
    return np.array([x,y,z]),ry,rx,rz,s
# ---------- logo ----------
def logo(f,u,cx,cy,sc=1.0):
    if u<0: return
    R=int(80*sc); th=int(22*sc); layer=np.zeros((H,W),np.float32)
    ccx=int(cx-215*sc)
    cv2.ellipse(layer,(ccx,int(cy)),(R,R),0,40,40+280*eo(u/0.45,3),1,th,cv2.LINE_AA)
    if u>0.35:
        m=np.zeros((H,W),np.float32); cv2.circle(m,(ccx,int(cy)),int(R*0.62),1,-1,cv2.LINE_AA); cv2.circle(m,(int(ccx+R*0.38),int(cy-R*0.08)),int(R*0.55),0,-1,cv2.LINE_AA)
        layer=np.maximum(layer,m*eo((u-0.35)/0.2))
    f+=cv2.GaussianBlur(layer,(0,0),14*sc)[...,None]*MAG*1.4+layer[...,None]*np.array([1.0,0.55,1.0])
    word='NEOFLIX'; sz=int(160*sc); x=cx-120*sc
    flick=[0.20,0.27,0.31,0.38,0.42,0.47,0.52]
    for i,c in enumerate(word):
        k=u-flick[i]; adv=font(sz,FO).getlength(c)+6*sc
        on=0 if k<0 else (1 if k>0.12 else (1 if int(k*60)%3!=1 else 0.25))
        if on>0:
            im=text_rgba(c,sz,(255,236,255),FO); glow(f,im,x+adv/2,cy,on,1.0,PURPLE*1.1+MAG*0.3,16,1.0); blit(f,im,x+adv/2,cy,on)
        x+=adv

def poster_full(name):
    im=np.asarray(_I.open(f'posters/{name}.png').convert('RGB')).astype(np.float32)/255
    h,w=im.shape[:2]; s=1080/h; fg=cv2.resize(im,(int(w*s),1080),interpolation=cv2.INTER_CUBIC)
    bg=cv2.resize(im,(1920,int(h*1920/w)),interpolation=cv2.INTER_AREA); oy=(bg.shape[0]-1080)//2; bg=bg[oy:oy+1080]
    bg=cv2.GaussianBlur(bg,(0,0),30)*0.45
    out=bg.copy(); x0=(1920-fg.shape[1])//2; out[:,x0:x0+fg.shape[1]]=fg
    sh=np.zeros((1080,1920),np.float32); sh[:,x0:x0+fg.shape[1]]=1; sh=cv2.GaussianBlur(sh,(0,0),40)
    return out, x0, fg.shape[1]
FULLIMG={n:poster_full(n) for _,n in FULL}
# ---------- background ----------
yy,xx=np.mgrid[0:H,0:W].astype(np.float32)
BG=np.zeros((H,W,3),np.float32)+np.array([0.018,0.01,0.035])
BG+=np.exp(-(((xx-W/2)/900)**2+((yy-H*0.45)/520)**2))[...,None]*np.array([0.12,0.035,0.2])
VIG=(1-0.5*np.clip(np.hypot((xx-W/2)/W,(yy-H/2)/H)/0.75,0,1)**2)[...,None]
rng=np.random.default_rng(5); PART=rng.random((90,4))

def clockface(t,cx,cy,R):
    lay=np.zeros((H,W,3),np.float32)
    cv2.circle(lay,(cx,cy),R,(1,1,1),-1,cv2.LINE_AA); cv2.circle(lay,(cx,cy),R,(1.0,0.3,0.95),14,cv2.LINE_AA)
    for k in range(12):
        a=k*math.pi/6; cv2.line(lay,(int(cx+R*0.8*math.cos(a)),int(cy+R*0.8*math.sin(a))),(int(cx+R*0.92*math.cos(a)),int(cy+R*0.92*math.sin(a))),(0.1,0.05,0.15),6,cv2.LINE_AA)
    am=t*18; ah=t*1.5
    cv2.line(lay,(cx,cy),(int(cx+R*0.75*math.sin(am)),int(cy-R*0.75*math.cos(am))),(0.1,0.05,0.15),10,cv2.LINE_AA)
    cv2.line(lay,(cx,cy),(int(cx+R*0.5*math.sin(ah)),int(cy-R*0.5*math.cos(ah))),(0.1,0.05,0.15),14,cv2.LINE_AA)
    return lay
def caption2(f,t,g):
    t0,t1,pos,sz,words=g
    if not (t0<=t<t1+0.15): return
    out=1-eo((t-t1)/0.15)
    if pos=='L':
        y=H/2-((len(words)-1)*sz*1.25)/2
        for tt,w,pl in words:
            k=t-tt
            if k>=0:
                im=word_img(w,sz,pl); s=1+0.35*(1-eo(k/0.14)); a=cl(k/0.06)*out; x=330
                if pl: glow(f,im,x,y,a,s,MAG,22,0.8)
                blit(f,im,x,y,a,s)
            y+=sz*1.25
        return
    if pos=='c2':
        g=(t0,t1,'b',sz,words); 
        # big bottom line over posters with dark band
        band=np.clip((np.arange(H)-(H-420))/300,0,1)[:,None,None]*0.75*out
        f*=1-band
        caption(f,t,(t0,t1,'b',sz,words)); return
    caption(f,t,g)
def render(t):
    f=BG.copy(); shake=(0.0,0.0); flash=0.0; ca=0
    for px,py,ps,sp in PART:
        x=(px*W+t*40*sp)%W; y=(py*H-t*25*(0.5+sp))%H
        cv2.circle(f,(int(x),int(y)),int(1+ps*2.5),(0.5+0.4*ps,0.3,0.9),-1,cv2.LINE_AA)
    if t<1.0:
        s=''.join(ch for tt,ch in PSS if t>=tt)
        if s:
            im=text_rgba(s,230,(235,225,255)); a=1-eo((t-0.88)/0.12); glow(f,im,W/2,H/2,a,1.0,PURPLE,20,0.6); blit(f,im,W/2,H/2,a)
    for g in GROUPS[:2]: caption(f,t,g)
    if 2.6<=t<2.82: k=t-2.6; amp=(1-k/0.22)*18; shake=(amp*math.sin(k*90),amp*math.cos(k*70)); ca=amp*0.5
    ps=phone_state(t)
    if ps is not None:
        c,ry,rx,rz,sc_=ps; tex=phone_tex(feed_top(t)); spec=((t-PHONE_IN)*0.5)%2.2-0.4
        fast = t<PHONE_IN+0.45 or t>DIVE[0]
        if fast:
            acc=None
            for k in range(4):
                tt=t-k*(0.5/FPS)/4; s_=phone_state(tt)
                if s_ is None: continue
                g=f.copy(); draw_obj(g,tex,s_[0],s_[1],s_[2],s_[3],s_[4],spec); acc=g if acc is None else acc+g
            if acc is not None: f=acc/4
        else: draw_obj(f,tex,c,ry,rx,rz,sc_,spec)
    if PHONE_IN<=t<DIVE[0]+0.1:
        caption2(f,t,GROUPS[2])
        for i,(tt,txt) in enumerate(CHIPS):
            if t>=tt:
                k=t-tt; s=back(k/0.3,2.2); a=cl(k/0.08)*(1-eo((t-DIVE[0])/0.12))
                tim=text_rgba(txt,46,(255,255,255),FB); pw=tim.shape[1]+70; ph=88
                p=rrect(pw,ph,44,(0.28,0.1,0.4),(0.18,0.07,0.3)); ol=rrect(pw,ph,44,(1.0,0.4,1.0))
                ol[...,3]=np.clip(ol[...,3]-cv2.erode(ol[...,3],np.ones((9,9),np.uint8)),0,1)
                x=W-330; y=H/2-255+i*170+8*math.sin(t*2+i)
                glow(f,ol,x,y,a,max(0.01,s),MAG,14,0.6); blit(f,p,x,y,a*0.92,max(0.01,s)); blit(f,ol,x,y,a,max(0.01,s)); blit(f,tim,x,y,a,max(0.01,s))
    # full-screen posters
    if DIVE[1]-0.15<=t<9.5:
        cur=None
        for tt,n in FULL:
            if t>=tt-0.15 if tt==FULL[0][0] else t>=tt: cur=(tt,n)
        tt,n=cur; img,x0,fw=FULLIMG[n]; u=t-tt
        zoom=1.0+0.06*cl(u/0.5)+0.12*(1-eo(u/0.12)) if tt!=FULL[0][0] else 1.0+0.05*cl(u/0.7)
        M=cv2.getRotationMatrix2D((W/2,H/2),0,zoom); im=cv2.warpAffine(img,M,(W,H),borderMode=cv2.BORDER_REFLECT)
        a=cl((t-(DIVE[1]-0.15))/0.15)
        f=f*(1-a)+im*a
        if tt!=FULL[0][0] and u<0.07: flash=max(flash,0.45*(1-u/0.07))
        if t>9.35: f*=1-eo((t-9.35)/0.15)
        caption2(f,t,GROUPS[3])
    # gag
    if GAG[0]<=t<11.45:
        out=1-eo((t-11.3)/0.15)
        lay=clockface(t-GAG[0],int(W/2),int(H/2-60),230)
        m=(lay.sum(2)>0).astype(np.float32)[...,None]
        k0=eo((t-GAG[0])/0.25); ws=0.4+0.6*back((t-GAG[0])/0.35)
        M=cv2.getRotationMatrix2D((W/2,H/2-60),8*math.sin((t-GAG[0])*20)*(t<GAG[5]),ws)
        lay=cv2.warpAffine(lay,M,(W,H)); m=cv2.warpAffine(m,M,(W,H))[...,None]
        f=f*(1-m*out*0.95)+lay*m*out*0.95
        ws_=[(GAG[0],GAG[1]),(GAG[0]+0.25,GAG[2]),(GAG[0]+0.5,GAG[3])]
        ims=[text_rgba(w,96) for _,w in ws_]; tw=sum(i.shape[1] for i in ims)+40*2; x=W/2-tw/2; y=H-170
        for (tt,w),im in zip(ws_,ims):
            if t>=tt: blit(f,im,x+im.shape[1]/2,y,cl((t-tt)/0.06)*out*(0.4 if t>GAG[5] else 1),1+0.3*(1-eo((t-tt)/0.14)))
            x+=im.shape[1]+40
        if t>=GAG[4]:
            L=tw*eo((t-GAG[4])/0.15); cv2.line(f,(int(W/2-tw/2),int(y+8)),(int(W/2-tw/2+L),int(y-8)),(1.0,0.3,0.95),16,cv2.LINE_AA)
        if t>=GAG[5]:
            k=t-GAG[5]; im=word_img('НЕТ.',260,1); s=1+0.6*(1-eo(k/0.16))
            glow(f,im,W/2,H/2-60,cl(k/0.04)*out,s,MAG,30,1.0); blit(f,im,W/2,H/2-60,cl(k/0.04)*out,s)
            if k<0.25: amp=(1-k/0.25)*26; shake=(amp*math.sin(k*95),amp*math.cos(k*71)); ca=amp*0.6
            if k<0.08: flash=max(flash,0.5*(1-k/0.08))
    caption(f,t,GROUPS[4])
    if ARROW[0]<=t<ARROW[1]+0.15:
        k=t-ARROW[0]; a=cl(k/0.1)*(1-eo((t-ARROW[1])/0.15)); bob=abs(math.sin(k*math.pi/0.35))*40
        arr=np.zeros((240,200,4),np.float32); m=np.zeros((240,200),np.float32)
        cv2.rectangle(m,(75,0),(125,140),1,-1); cv2.fillPoly(m,[np.int32([[10,120],[190,120],[100,235]])],1,cv2.LINE_AA)
        arr[...,:3]=np.array([1.0,0.4,1.0]); arr[...,3]=m
        glow(f,arr,W/2,H-170+bob,a,1.0,MAG,20,0.8); blit(f,arr,W/2,H-170+bob,a)
    if t>=LOGO:
        u=t-LOGO; logo(f,u,W/2,H/2-90,1.1)
        a=eo((u-0.8)/0.3)
        if a>0: blit(f,text_rgba('Telegram  •  новые серии раньше всех',52,(230,215,255),FB),W/2,H/2+90,a)
        a2=eo((u-1.2)/0.3)
        if a2>0:
            p=word_img('Ссылка в описании  ↓',64,1); s=max(0.01,back((u-1.2)/0.35)); glow(f,p,W/2,H/2+230,a2,s,MAG,22,0.7); blit(f,p,W/2,H/2+230,a2,s)
        if u<0.12: flash=max(flash,0.6*(1-u/0.12))
        if t>DUR-0.5: f*=1-eo((t-DUR+0.5)/0.5)
    if 2.98<=t<3.1: flash=max(flash,0.6*(1-(t-2.98)/0.12))
    if shake!=(0.0,0.0):
        M=np.float32([[1,0,shake[0]],[0,1,shake[1]]]); f=cv2.warpAffine(f,M,(W,H),borderMode=cv2.BORDER_REFLECT)
    f*=VIG
    sm=cv2.resize(np.clip(f-0.75,0,None),(480,270)); sm=cv2.GaussianBlur(sm,(0,0),6); f+=cv2.resize(sm,(W,H))*0.5
    if ca>0.5:
        o=int(ca); f[:,:,0]=np.roll(f[:,:,0],o,1); f[:,:,2]=np.roll(f[:,:,2],-o,1)
    if flash>0: f=f*(1-flash)+np.array([1.0,0.85,1.0])*flash
    return f
only=[float(a) for a in sys.argv[2:]]
if only:
    for t in only: cv2.imwrite(f'q_{t:.2f}.jpg',(np.clip(render(t),0,1)[...,::-1]*255).astype(np.uint8))
    sys.exit()
p=subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r','60','-i','-','-i','outro3.wav',
  '-c:v','libx264','-preset','medium','-crf','18','-pix_fmt','yuv420p','-c:a','aac','-b:a','192k','-shortest','-movflags','+faststart',sys.argv[1]],stdin=subprocess.PIPE)
for i in range(NF): p.stdin.write((np.clip(render(i/FPS),0,1)*255).astype(np.uint8).tobytes())
p.stdin.close(); p.wait()
