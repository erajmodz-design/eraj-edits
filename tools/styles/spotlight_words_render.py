import numpy as np, subprocess, sys, cv2
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from tl3 import SH,TL
FPS=30; BW,BH=1080,552; W,H=1080,1920; Y0=(H-BH)//2
rng=np.random.default_rng(5)
FR='/home/user/eraj-edits/templates/fonts/Jost-Regular.ttf'; FB='/home/user/eraj-edits/templates/fonts/Jost-Bold.ttf'; FL='/home/user/eraj-edits/templates/fonts/Unbounded-Black.ttf'
FS=int(sys.argv[2]) if len(sys.argv)>2 else 30
C={}
def load(k):
    if k not in C:
        d=np.load(f'cache/{k}.npz'); C[k]=(d['f'],d['m'].astype(np.float32)/255)
    return C[k]
def comp(fg,bg,m): return (fg.astype(np.float32)*m[...,None]+bg.astype(np.float32)*(1-m[...,None])).clip(0,255).astype(np.uint8)
yy,xx=np.mgrid[0:BH,0:BW].astype(np.float32)
def grade(img,m,part2):
    f=img.astype(np.float32); g=f@np.array([0.299,0.587,0.114],np.float32)
    f=g[...,None]*0.58+f*0.42
    f=255*(f/255)**1.12
    ys,xs=np.nonzero(m>0.5)
    cx,cy=(xs.mean(),ys.mean()) if len(xs)>200 else (BW/2,BH/2)
    vig=np.clip(1-((xx-cx)/(BW*0.55))**2-((yy-cy)/(BH*0.9))**2,0,1)**1.2
    bgk=(0.30 if part2 else 0.18)*(0.35+0.65*vig)
    sub=0.55+0.45*vig
    k=m*sub+(1-m)*bgk
    return (f*k[...,None]).clip(0,255).astype(np.uint8)
def textlayer(txt,bold,cx,cy,fs=None):
    fs=fs or FS
    im=Image.new('L',(BW,BH),0); d=ImageDraw.Draw(im)
    fr=ImageFont.truetype(FR,fs); fb=ImageFont.truetype(FB,fs)
    parts=[(txt,fr)] if not bold else [(txt[:txt.index(bold)],fr),(bold,fb),(txt[txt.index(bold)+len(bold):],fr)]
    widths=[d.textlength(p,font=f) for p,f in parts]; tw=sum(widths)
    cx=min(max(cx,tw/2+40),BW-tw/2-40); x=cx-tw/2
    for (p,f),w in zip(parts,widths): d.text((x,cy),p,font=f,fill=255,anchor='lm'); x+=w
    a=np.asarray(im).astype(np.float32)/255
    glow=np.asarray(im.filter(ImageFilter.GaussianBlur(8))).astype(np.float32)/255
    glow2=np.asarray(im.filter(ImageFilter.GaussianBlur(24))).astype(np.float32)/255
    # white at the top of the letters fading to grey at the bottom (like the reference)
    grad=np.clip(1-(yy-(cy-fs*0.4))/(fs*0.9),0.62,1.0)
    return a*grad, np.clip(glow*1.1+glow2*0.8,0,1)
def shift(x,dx,dy):
    M=np.float32([[1,0,dx],[0,1,dy]]); return cv2.warpAffine(x,M,(BW,BH))
def addtext(img,T,dx=0,dy=0,behind=None):
    a,gl=T
    if dx or dy: a,gl=shift(a,dx,dy),shift(gl,dx,dy)
    if behind is not None: a=a*(1-behind); gl=gl*(1-behind*0.7)
    f=img.astype(np.float32)
    f=f*(1-np.clip(cv2.GaussianBlur(a,(0,0),12)*1.6,0,0.82)[...,None])   # soft dark halo for contrast
    f=f+255*0.55*gl[...,None]
    f=f*(1-a[...,None])+255*a[...,None]
    return f.clip(0,255).astype(np.uint8)
def push(img,s,rot=0):
    if abs(s-1)<1e-3 and rot==0: return img
    M=cv2.getRotationMatrix2D((BW/2,BH/2),rot,s); return cv2.warpAffine(img,M,(BW,BH),borderMode=cv2.BORDER_REFLECT)
def neg(img):
    g=255-cv2.cvtColor(img,cv2.COLOR_RGB2GRAY); g=np.clip(g.astype(np.float32)*0.5+140,0,255)
    return np.repeat(g[...,None],3,2).astype(np.uint8)
def grain(img): return np.clip(img.astype(np.int16)+rng.integers(-7,8,(BH,BW,1),dtype=np.int16),0,255).astype(np.uint8)
LOGO={}
def logo_frame(j,n):
    t=j/max(1,n-1)
    if 'txt' not in LOGO:
        im=Image.new('L',(BW,BH),0); d=ImageDraw.Draw(im)
        d.text((BW/2,BH/2),'ERAJ EDITZ',font=ImageFont.truetype(FL,90),fill=255,anchor='mm')
        a=np.asarray(im).astype(np.float32)/255
        st=np.asarray(im.filter(ImageFilter.MaxFilter(11))).astype(np.float32)/255
        LOGO['txt']=(a,st)
    a,st=LOGO['txt']
    # blue -> purple gradient across x, used for the ring, the outline and the glow
    gx=np.clip(xx/BW,0,1)[...,None]
    BP=(1-gx)*np.array([40,140,255],np.float32)+gx*np.array([170,60,255],np.float32)
    img=np.zeros((BH,BW,3),np.float32)
    # neon ring: grows in, a bright spark runs around it
    R=150+70*min(1,t*1.8); r=np.hypot(xx-BW/2,yy-BH/2); ang=np.arctan2(yy-BH/2,xx-BW/2)
    ring=np.exp(-((r-R)/5)**2); spark=np.exp(-((((ang-(t*5.5-1.6))+np.pi)%(2*np.pi)-np.pi)/0.35)**2)*ring
    rg=cv2.GaussianBlur(ring,(0,0),14)*1.6+cv2.GaussianBlur(ring,(0,0),40)*1.4
    img+=BP*(ring+rg)[...,None]+255*spark[...,None]*1.2
    # outline (gradient) + outer glow, white letters on top, thin red brand line under it
    outline=np.clip(st-a,0,1); glow=cv2.GaussianBlur(st,(0,0),18)
    img=img*(1-st[...,None]*0.9)+BP*(outline+glow*1.3)[...,None]
    fill=255*(1-0.18*np.clip((yy-BH/2+40)/80,0,1))
    img=img*(1-a[...,None])+fill[...,None]*a[...,None]
    ys=int(BH/2+62); img[ys:ys+5,int(BW/2-150):int(BW/2+150)]=(255,31,61)
    s=0.86+0.14*min(1,t*2)
    img=push(img.clip(0,255).astype(np.uint8),s)
    if j in (0,1,n-2):   # chromatic split glitch
        img=img.copy(); img[...,0]=np.roll(img[...,0],14,1); img[...,2]=np.roll(img[...,2],-14,1)
    x=int(30+rng.integers(-6,6)); w=int(rng.integers(8,22))
    col=rng.integers(120,255,(BH,1,1)); img[:,x:x+w]=np.repeat(col,w,1).repeat(3,2)
    return img
def first_frame_of_next(i):
    for e in TL[i+1:]:
        if e[0]=='shot': f,m=load(e[3]); return grade(f[0],m[0],e[1]>=176)
    return np.zeros((BH,BW,3),np.uint8)
def render(out):
    ff=subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(FPS),'-i','-',
      '-i','ref_audio.wav','-filter_complex','[1:a]loudnorm=I=-15:TP=-1.5[a]','-map','0:v','-map','[a]','-shortest',
      '-c:v','libx264','-crf','17','-preset','medium','-pix_fmt','yuv420p','-c:a','aac','-b:a','192k','-movflags','+faststart',out],stdin=subprocess.PIPE)
    def put(img):
        fr=np.zeros((H,W,3),np.uint8); fr[Y0:Y0+BH]=grain(img); ff.stdin.write(fr.tobytes())
    for i,e in enumerate(TL):
        kind,a,b=e[0],e[1],e[2]; n=b-a
        if kind=='black':
            for j in range(n): put(np.zeros((BH,BW,3),np.uint8))
        elif kind=='flash':
            nxt=first_frame_of_next(i); bl=cv2.blur(nxt,(9,121)); bl=cv2.blur(bl,(61,9))
            for j in range(n):
                w=0.86 if n==1 else 0.92-0.4*j/(n-1)
                put((bl.astype(np.float32)*(1-w)+250*w).astype(np.uint8))
        elif kind=='logo':
            for j in range(n): put(logo_frame(j,n))
        else:
            k,p=e[3],e[4]; F,M=load(k); txt,bold=SH[k][3],SH[k][4]; part2=a>=176
            ys,xs=np.nonzero(M[min(n-1,8)]>0.5)
            cx=float(np.clip(xs.mean(),260,BW-260)) if len(xs)>200 else BW/2
            R0=min(n-1,8); g0=grade(F[R0],M[R0],part2).astype(np.float32).mean(2)
            best=None
            for yc in np.arange(BH*0.25,BH*0.9,6):
                y0,y1=int(yc-18),int(yc+18); x0,x1=int(cx-240),int(cx+240)
                v=np.percentile(g0[y0:y1,max(0,x0):x1],90)+0.05*abs(yc-BH*0.6)
                if best is None or v<best[0]: best=(v,yc)
            cy=float(best[1])
            T=textlayer(txt,bold,cx,cy,44 if not part2 else 34) if txt else None
            cen=[]
            for j in range(n):
                y_,x_=np.nonzero(M[j]>0.5); cen.append((x_.mean(),y_.mean()) if len(x_)>200 else (np.nan,np.nan))
            cen=np.array(cen); 
            for c in range(2):
                v=cen[:,c]; ok=~np.isnan(v); v[~ok]=np.interp(np.flatnonzero(~ok),np.flatnonzero(ok),v[ok]) if ok.any() else 0
                cen[:,c]=np.convolve(np.pad(v,3,mode='edge'),np.ones(7)/7,'valid')
            behind_mode=False
            if T is not None:
                ov=(T[0]>0.3); behind_mode=ov.sum()>0 and (M[0][ov]>0.5).mean()<0.35
            for j in range(n):
                g=a+j; t=j/max(1,n-1); f=F[j]; m=M[j]
                img=grade(f,m,part2); clean=img
                # clones: cut-out copies to the sides, drawn over the text
                nc=p.get('clones',0)
                offs=[-300,300,-560,560][:nc] if nc!=1 else [-330]
                for ci,dx in enumerate(offs):
                    cm=np.roll(m,dx,1); cf=np.roll(clean,dx,1)
                    if dx<0: cm[:,BW+dx:]=0
                    else: cm[:,:dx]=0
                    clone=(cf*0.6).astype(np.uint8)
                    if g in p.get('negclone',[]) and ci==len(offs)-1: clone=neg(np.roll(f,dx,1))
                    img=comp(clone,img,cm)
                if T is not None:
                    dx,dy=cen[j]-cen[min(n-1,8)]; dx=float(np.clip(dx,-200,200)); dy=float(np.clip(dy,-80,80)); dy=float(np.clip(cy+dy,BH*0.14,BH*0.88)-cy)
                    sa=shift(T[0],dx,dy)>0.3; frac=(m[sa]>0.5).mean() if sa.any() else 0
                    img=addtext(img,T,dx,dy,m if frac<0.08 else None)
                if p.get('fadein') and j<p['fadein']: img=(img*(j/p['fadein'])).astype(np.uint8)
                if p.get('lightbar') and j<p['lightbar']:
                    bar=np.exp(-((yy-BH*0.12)/14)**2)*np.exp(-((xx-cx)/260)**4)
                    img=np.clip(img.astype(np.float32)*1.6+255*bar[...,None]*1.5,0,255).astype(np.uint8)
                if p.get('whip') and j<p['whip']:
                    q=1-j/p['whip']; img=cv2.blur(img,(int(1+q*20)|1,int(1+q*140)|1))
                    img=np.clip(img.astype(np.float32)*(1+0.8*q),0,255).astype(np.uint8)
                if p.get('fadeout'):
                    f0,f1=p['fadeout']
                    if g>=f0: img=(img*max(0,1-(g-f0)/(f1-f0))).astype(np.uint8)
                img=push(img,1.0+0.05*t+(0.12 if p.get('tilt') else 0),(6-3*t) if p.get('tilt') else 0)
                put(img)
        print(e[:3],file=sys.stderr,flush=True)
    ff.stdin.close(); ff.wait()
if __name__=='__main__': render(sys.argv[1])
