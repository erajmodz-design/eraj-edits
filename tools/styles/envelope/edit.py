import numpy as np, subprocess, sys, cv2, json
from PIL import Image, ImageDraw, ImageFont, ImageFilter
FPS=30; BW,BH=1080,608; W,H=1080,1920; Y0=(H-BH)//2; BAR=34
P=json.load(open('plan.json')); CUTS=P['cuts']; PK=json.load(open('picks.json'))
M=json.load(open('meas.json')); S=np.array(M['S']); B=np.array(M['B']); SH=np.array(M['sh'])
SRC={'g':('../gojo.mp4',30000/1001),'t':('../toji.mp4',60000/1001)}
FI='/usr/share/fonts/opentype/inter/Inter-Bold.otf'; FX='/usr/share/fonts/opentype/inter/Inter-ExtraBold.otf'
rng=np.random.default_rng(3)
N=1893
# ---------- reference envelopes ----------
blurE=np.zeros(N); flashE=np.zeros(N)
for i in range(len(CUTS)):
    a=CUTS[i]; b=CUTS[i+1] if i+1<len(CUTS) else N
    s=S[a:b]; p90=np.percentile(s,90)+1e-6; blurE[a:b]=np.clip((0.5-s/p90)/0.5,0,1)
    med=np.median(B[a:b]); flashE[a:b]=np.clip((B[a:b]-med-28)/60,0,1)*0.85
near=np.zeros(N,bool)
for c in CUTS:
    near[max(0,c-6):min(N,c+6)]=True
blurE=np.where(near,blurE*0.75,np.where(blurE>0.85,blurE*0.5,0))
hp=SH-np.array([np.convolve(np.pad(SH[:,k],5,mode='edge'),np.ones(11)/11,'valid') for k in range(2)]).T
shake=np.clip(hp*(BW/320)*1.2,-70,70)
# reference colour per frame (Lab mean/std), used for a partial grade transfer
raw=subprocess.run(['ffmpeg','-v','error','-i','ref.mp4','-vf','scale=160:90','-f','rawvideo','-pix_fmt','rgb24','-'],capture_output=True).stdout
RF=np.frombuffer(raw,np.uint8).reshape(-1,90,160,3)[:,8:82]
RL=[cv2.cvtColor(f.astype(np.float32)/255,cv2.COLOR_RGB2LAB).reshape(-1,3) for f in RF]
RST=np.array([[l.mean(0),l.std(0)] for l in RL])
# ---------- helpers ----------
def decode(s,t,dur):
    path,fps=SRC[s]
    raw=subprocess.run(['ffmpeg','-v','error','-ss',str(t),'-i',path,'-t',str(dur),'-vf',f'scale={BW}:{BH}','-f','rawvideo','-pix_fmt','rgb24','-'],capture_output=True).stdout
    return np.frombuffer(raw,np.uint8).reshape(-1,BH,BW,3),fps
def frame_at(fr,ft):
    i=min(int(ft),len(fr)-1); j=min(i+1,len(fr)-1); w=ft-int(ft)
    return fr[i].astype(np.float32)*(1-w)+fr[j].astype(np.float32)*w
def colour(x,g,k=0.3):
    lab=cv2.cvtColor(np.clip(x/255,0,1).astype(np.float32),cv2.COLOR_RGB2LAB)
    m=lab.reshape(-1,3).mean(0); sd=lab.reshape(-1,3).std(0)+1e-3
    tm,ts=RST[min(g,len(RST)-1)]
    km=np.array([0.12,k,k]); ks=np.array([0.0,k*0.5,k*0.5])
    tgt=(lab-m)/sd*(sd*(1-ks)+ts*ks)+(m*(1-km)+tm*km)
    return np.clip(cv2.cvtColor(tgt.astype(np.float32),cv2.COLOR_LAB2RGB)*255,0,255)
def zoomblur(x,amt):
    if amt<0.04: return x
    acc=np.zeros_like(x); n=7
    for q in range(n):
        s=1+0.35*amt*q/(n-1); Mx=cv2.getRotationMatrix2D((BW/2,BH/2),0,s); acc+=cv2.warpAffine(x,Mx,(BW,BH),borderMode=cv2.BORDER_REFLECT)
    return acc/n
def move(x,dx,dy,z=1.0,rot=0):
    Mx=cv2.getRotationMatrix2D((BW/2,BH/2),rot,z); Mx[0,2]+=dx; Mx[1,2]+=dy
    return cv2.warpAffine(x,Mx,(BW,BH),borderMode=cv2.BORDER_REFLECT)
def bloom(x):
    hi=np.clip(x-200,0,255); return x+cv2.GaussianBlur(hi,(0,0),14)*0.5+cv2.GaussianBlur(hi,(0,0),40)*0.3
def rgbsplit(x,k):
    k=int(k)
    if k<1: return x
    y=x.copy(); y[...,0]=np.roll(x[...,0],k,1); y[...,2]=np.roll(x[...,2],-k,1); return y
def finish(x,g):
    x=x.copy(); x[:BAR]=0; x[-BAR:]=0
    x=x+rng.normal(0,5,(BH,BW,1)).astype(np.float32)
    return np.clip(x,0,255).astype(np.uint8)
def textimg(txt,font,size,glow=True,fill=255):
    f=ImageFont.truetype(font,size); d=ImageDraw.Draw(Image.new('L',(8,8))); w=int(d.textlength(txt,font=f))+40
    im=Image.new('L',(w,size+40),0); ImageDraw.Draw(im).text((20,20),txt,font=f,fill=fill)
    a=np.asarray(im).astype(np.float32)/255
    g=np.asarray(im.filter(ImageFilter.GaussianBlur(size*0.25))).astype(np.float32)/255 if glow else a*0
    return a,g
def paste_text(x,a,g,cx,cy,shadow=False,alpha=1.0,glowc=(255,255,255)):
    h,w=a.shape; x0=int(cx-w/2); y0=int(cy-h/2)
    xs0,ys0=max(0,x0),max(0,y0); xs1,ys1=min(BW,x0+w),min(BH,y0+h)
    if xs1<=xs0 or ys1<=ys0: return x
    aa=a[ys0-y0:ys1-y0,xs0-x0:xs1-x0][...,None]*alpha; gg=g[ys0-y0:ys1-y0,xs0-x0:xs1-x0][...,None]*alpha
    reg=x[ys0:ys1,xs0:xs1]
    if shadow: sh=cv2.GaussianBlur(a,(0,0),6)[ys0-y0:ys1-y0,xs0-x0:xs1-x0][...,None]*alpha; reg=reg*(1-np.clip(sh*1.5,0,0.8))
    reg=reg+gg*np.array(glowc,np.float32)*0.8; reg=reg*(1-aa)+255*aa
    x[ys0:ys1,xs0:xs1]=reg; return x
# ---------- subtitles ----------
WJ=json.load(open('words.json'))
FIX={'gojo1':'Прости, Аманай. Прямо сейчас я за тебя ничуть не злюсь.','gojo2':'У меня даже ненависти ни к кому нет.',
'gojo_heaven':'В небе и на земле из достойных лишь я.','gojo_purple':'Иллюзорная техника: Пурпурный.',
'gojo_last':'Есть что сказать напоследок?','toji_nothing':'Нечего.','toji_kid':'Пройдёт два-три года, и моего пацана продадут Дзэнинам. Делай, что хочешь.'}
PLACE={'gojo1':7.75,'gojo2':14.55,'gojo_purple':19.85,'gojo_heaven':22.7,'gojo_last':26.35,'toji_nothing':29.05,'toji_kid':30.9}
SUBS=[]   # (t0,t1,[(time,word)])
for k,t0 in PLACE.items():
    wl=WJ[k]; s0,s1=wl[0][0],wl[-1][1]; words=FIX[k].split()
    L=np.cumsum([0]+[len(w)+1 for w in words]); tt=[t0+s0+(s1-s0)*L[i]/L[-1] for i in range(len(words))]
    dur=float(subprocess.run(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',f'v_{k}.wav'],capture_output=True,text=True).stdout)
    SUBS.append((t0+s0,t0+dur+0.35,list(zip(tt,words)),k))
SUBCACHE={}
def subtitle(x,g):
    t=g/FPS
    for t0,t1,wl,k in SUBS:
        if k=='gojo_purple' and 597<=g<629: continue
        if t0<=t<t1:
            shown=[w for tw,w in wl if tw<=t]
            if not shown: return x
            # wrap into 2 lines when long
            txt=' '.join(shown)
            lines=[txt] if len(' '.join(w for _,w in wl))<30 else None
            if lines is None:
                allw=[w for _,w in wl]; half=(len(allw)+1)//2
                l1=' '.join(shown[:half]); l2=' '.join(shown[half:]); lines=[l1]+([l2] if l2 else [])
            for li,ln in enumerate(lines):
                key=ln
                if key not in SUBCACHE: SUBCACHE[key]=textimg(ln,FI,36,glow=False)
                a,_=SUBCACHE[key]; x=paste_text(x,a,a*0,BW/2,BH-BAR-62+li*46-(len(lines)-1)*46,shadow=True)
    return x
# ---------- brand text (where the reference shows its own tag) ----------
BRAND=textimg('ERAJ EDITZ',FX,96)
def brand(x,g):
    for a0,a1 in ((636,650),(1209,1222)):
        if a0<=g<a1:
            u=(g-a0)/(a1-a0); a,gl=BRAND; s=0.8+0.25*u
            a2=cv2.resize(a,None,fx=s,fy=s); g2=cv2.resize(gl,None,fx=s,fy=s)
            x=paste_text(x,a2,g2,BW/2+rng.integers(-6,7),BH/2+rng.integers(-4,5),alpha=min(1,(1-u)*3),glowc=(170,200,255))
    return x
# ---------- triple slanted panels ----------
PAN={513:[('t',340.5),('t',344.5),('t',26.5)],552:[('g',588.3),('t',688.5),('g',474.5)],597:[('t',710.2),('g',114.4),('t',464.2)]}
yy,xx=np.mgrid[0:BH,0:BW]
def panel_masks():
    k=0.28; e1=BW/3+(yy-BH/2)*k; e2=2*BW/3+(yy-BH/2)*k
    return [(xx<e1-6),(xx>e1+6)&(xx<e2-6),(xx>e2+6)]
PM=panel_masks()
TITLE=textimg('ИЛЛЮЗОРНАЯ ТЕХНИКА: ПУРПУРНЫЙ',FX,44)
# ---------- outro ----------
def outro(j,n,face):
    x=np.zeros((BH,BW,3),np.float32)
    vig=np.clip(1-((xx-BW/2)/(BW*0.5))**2-((yy-BH/2)/(BH*0.6))**2,0,1); x+=np.array([20,40,50],np.float32)*vig[...,None]
    t=j/FPS; cx,cy=BW/2,BH/2-20
    if t<1.6:
        r=95*min(1,t/0.35)**0.6
        if r>4:
            fc=cv2.resize(face,(int(2*r),int(2*r))); m=((xx-cx)**2+(yy-cy)**2<r*r)
            y0,x0=int(cy-r),int(cx-r); sub=np.zeros_like(x); sub[y0:y0+fc.shape[0],x0:x0+fc.shape[1]]=fc[:BH-y0,:BW-x0]
            x=np.where(m[...,None],sub,x)
            ring=np.exp(-((np.hypot(xx-cx,yy-cy)-r-6)/3)**2); x+=ring[...,None]*np.array([200,230,255])
            x+=cv2.GaussianBlur(ring,(0,0),14)[...,None]*np.array([90,160,255])*1.5
            a,gl=BRANDS; x=paste_text(x,a,gl,cx,cy+r+48,alpha=min(1,t/0.4),glowc=(255,31,61))
    else:
        u=t-1.6; bob=10*np.sin(u*6)
        pts=np.array([[cx-34,cy-10+bob],[cx,cy+24+bob],[cx+34,cy-10+bob]],np.int32)
        im=np.zeros((BH,BW),np.float32); cv2.polylines(im,[pts],False,1.0,10,cv2.LINE_AA)
        cv2.circle(im,(int(cx),int(cy-34+bob)),7,1.0,-1,cv2.LINE_AA)
        x+=im[...,None]*230+cv2.GaussianBlur(im,(0,0),12)[...,None]*np.array([120,200,255])*2
    if j>n-40: x*=max(0,(n-j)/40)
    return x
BRANDS=textimg('ERAJ EDITZ',FX,40)
# ---------- render ----------
import os
R0=int(os.environ.get('R0',0)); R1=int(os.environ.get('R1',99999))
ff=subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(FPS),'-i','-','-i','mix.wav',
   '-map','0:v','-map','1:a','-shortest','-c:v','libx264','-crf','18','-preset','medium','-pix_fmt','yuv420p','-c:a','aac','-b:a','192k','-movflags','+faststart',sys.argv[1]],stdin=subprocess.PIPE)
def put(x):
    fr=np.zeros((H,W,3),np.uint8); fr[Y0:Y0+BH]=x; ff.stdin.write(fr.tobytes())
CALM=set(range(7,12))
for i in range(len(CUTS)):
    a=CUTS[i]; b=CUTS[i+1] if i+1<len(CUTS) else N; L=b-a
    if not (R0<=a<R1): continue
    if i==0:
        fr,_=decode(*PK['k01'][:2],0.2)
        for j in range(L): put(finish(fr[0].astype(np.float32)*(j/L)**2*0.6,a+j))
        continue
    if a==1707:
        face_fr,_=decode('g',592.6,0.05); f0=face_fr[0]; face=f0[60:540,300:780].astype(np.float32)
        for j in range(L): put(finish(outro(j,L,face),a+j))
        continue
    if a in PAN:
        clips=[decode(s,t,L/30+0.3) for s,t in PAN[a]]
        for j in range(L):
            g=a+j; x=np.zeros((BH,BW,3),np.float32)
            for (fr,fps),pm in zip(clips,PM):
                c=frame_at(fr,j*fps/30*0.8)
                if a==513: gg=c.mean(2,keepdims=True); c=gg*np.ones(3)*1.1
                x=np.where(pm[...,None],c,x)
            x=move(x,shake[g,0],shake[g,1],1.04+0.04*j/L)
            if a==552 and j%6<2: x=rgbsplit(x,10)
            x=bloom(colour(x,g,0.35))
            if a==597:
                a_,gl=TITLE; x=x*(1-0.55*np.exp(-((yy-BH/2)/70)**2)[...,None]); x=paste_text(x,a_,gl,BW/2,BH/2,shadow=True,alpha=min(1,j/4),glowc=(180,90,255))
            x=zoomblur(x,blurE[g]); x=x*(1-flashE[g])+255*flashE[g]
            x=subtitle(x,g); put(finish(x,g))
        print(a,'panels',file=sys.stderr,flush=True); continue
    s,t,_=PK[f'k{i:02d}']
    u=(np.arange(L)+0.5)/L
    v=np.full(L,0.75) if i in CALM else 0.5+1.5*np.abs(2*u-1)**3
    fr,fps=decode(s,t,v.sum()/30+0.4)
    st=np.concatenate([[0],np.cumsum(v)])/30*fps
    for j in range(L):
        g=a+j; f0,f1=st[j],st[j+1]; n=max(1,int(round(f1-f0)))
        x=np.mean([frame_at(fr,f0+(f1-f0)*q/n) for q in range(n)],axis=0) if n>1 else frame_at(fr,f0)
        z=1.03+0.05*j/L+(0.12*(1-j/3) if j<3 and a>=629 else 0)
        x=move(x,shake[g,0],shake[g,1],z,shake[g,0]*0.03)
        x=colour(x,g); x=bloom(x)
        x=zoomblur(x,blurE[g])
        if a>=629 and j<2: x=rgbsplit(x,14-6*j)
        if flashE[g]>0.05: x=rgbsplit(x*(1-flashE[g])+255*flashE[g],8*flashE[g])
        x=brand(x,g); x=subtitle(x,g); put(finish(x,g))
    print(a,s,t,file=sys.stderr,flush=True)
ff.stdin.close(); ff.wait()
