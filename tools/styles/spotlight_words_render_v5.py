import numpy as np, subprocess, sys, cv2
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import render3 as R
from render3 import BW,BH,W,H,Y0,FPS,xx,yy,comp,push,neg,grain,logo_frame,shift
from tl3 import SH,TL
rng=np.random.default_rng(9)
FR,FB=R.FR,R.FB
SCALE={'s1':1.0,'s2':1.0,'s3':1.0,'s4':0.62,'s5':0.62,'hero':0.48,'s9':1.0,'s10':1.0,'s11':1.0,'s12':1.0,'s13':1.0,'s14':1.0,'s15':1.0,'s16':1.0,'s17':1.0}
C={}
def load(k):
    if k not in C:
        d=np.load(f'cache/{k}.npz'); C[k]=(d['f'],d['m'].astype(np.float32)/255)
    return C[k]
EDGE=np.minimum(np.minimum(np.clip(xx/130,0,1),np.clip((BW-1-xx)/130,0,1)),np.clip(yy/90,0,1)).astype(np.float32)
def place(f,m,s,dx):
    """scale the shot about its bottom centre and move it sideways"""
    m=m*EDGE
    M=np.float32([[s,0,(1-s)*BW/2+dx],[0,s,(1-s)*BH]])
    return cv2.warpAffine(f,M,(BW,BH)),cv2.warpAffine(m,M,(BW,BH))
def light_subject(f,m):
    x=f.astype(np.float32); g=x@np.array([0.299,0.587,0.114],np.float32)
    x=g[...,None]*0.5+x*0.5
    ys=np.nonzero(m.max(1)>0.5)[0]; top,bot=(ys.min(),ys.max()) if len(ys) else (0,BH)
    key=np.clip(1.15-0.55*(yy-top)/max(1,bot-top),0.55,1.15)       # top light, falls off downwards
    x=255*(x/255)**1.1*key[...,None]
    # rim light along the silhouette
    er=cv2.erode((m>0.5).astype(np.uint8),np.ones((9,9),np.uint8)).astype(np.float32)
    rim=cv2.GaussianBlur(np.clip(m-er,0,1)*(m>0.97),(0,0),3)
    x+=rim[...,None]*np.array([170,200,255],np.float32)*0.9
    # glowing eyes: bright saturated blue/cyan pixels of the subject
    hsv=cv2.cvtColor(f,cv2.COLOR_RGB2HSV)
    eye=((hsv[...,0]>=80)&(hsv[...,0]<=125)&(hsv[...,1]>135)&(hsv[...,2]>140)&(m>0.5)).astype(np.uint8)
    eye[int(top+(bot-top)*0.6):]=0
    nl,lab,st,_=cv2.connectedComponentsWithStats(eye)
    keep=np.zeros(nl,bool); keep[1:]=(st[1:,4]>=8)&(st[1:,4]<=BW*BH*0.0025)
    eye=keep[lab].astype(np.float32)
    col=np.array([90,190,255],np.float32)
    x=x*(1-eye[...,None])+f.astype(np.float32)*eye[...,None]*1.2   # keep the eye colour
    bloom=cv2.GaussianBlur(eye,(0,0),5)*2.2+cv2.GaussianBlur(eye,(0,0),16)*2.5
    return x.clip(0,255), bloom[...,None]*col
def bgdark(f,m,k):
    vig=np.clip(1-((xx-BW/2)/(BW*0.6))**2-((yy-BH/2)/(BH*1.0))**2,0,1)
    return f.astype(np.float32)*(1-m[...,None])*k*vig[...,None]
def textlayer(txt,bold,cx,cy,fs,allbold=False):
    im=Image.new('L',(BW,BH),0); d=ImageDraw.Draw(im)
    fr=ImageFont.truetype(FB if allbold else FR,fs); fb=ImageFont.truetype(FB,fs)
    parts=[(txt,fr)] if not bold else [(txt[:txt.index(bold)],fr),(bold,fb),(txt[txt.index(bold)+len(bold):],fr)]
    ws=[d.textlength(p,font=f) for p,f in parts]; tw=sum(ws); cx=min(max(cx,tw/2+30),BW-tw/2-30); x=cx-tw/2
    for (p,f),w in zip(parts,ws): d.text((x,cy),p,font=f,fill=255,anchor='lm'); x+=w
    a=np.asarray(im).astype(np.float32)/255
    gl=np.asarray(im.filter(ImageFilter.GaussianBlur(fs*0.22))).astype(np.float32)/255*1.0+np.asarray(im.filter(ImageFilter.GaussianBlur(fs*0.7))).astype(np.float32)/255*0.9
    grad=np.clip(1-(yy-(cy-fs*0.4))/(fs*0.9),0.6,1.0)
    return a*grad,np.clip(gl,0,1)
def drawtext(x,T,k=1.0):
    a,gl=T; x=x+255*0.5*gl[...,None]*k; return x*(1-a[...,None]*k)+255*a[...,None]*k
# clone schedule for the hero block (frames 130..175)
CL=[('c1',-0.36,130,176,None),('c5',0.33,146,148,'neg'),('c2',-0.47,150,176,None),('c3',0.22,160,162,'neg'),
    ('c4',0.27,162,176,None),('c6',0.44,162,176,None),('c3',-0.2,166,176,None),('c4',0.27,168,170,'neg')]
WORDS={130:'SEALED ?',147:'BROKEN ?',161:'DEFEATED ?'}
KEEP={'s1','s2','s3'}
BGV={}
def bgvideo(n):
    if 'f' not in BGV:
        raw=subprocess.run(['ffmpeg','-v','error','-ss','2','-i','bg4.mp4','-vf',f'fps=30,scale={BW}:608,crop={BW}:{BH}','-frames:v','60','-f','rawvideo','-pix_fmt','rgb24','-'],capture_output=True).stdout
        BGV['f']=np.frombuffer(raw,np.uint8).reshape(-1,BH,BW,3)
    return BGV['f']
def shot_frames(k,n,a,p,part2):
    F,M=load(k); s=SCALE.get(k,0.9)
    R0=min(n-1,8)
    _,m0=place(F[R0],M[R0],s,0); xs=np.nonzero(m0.max(0)>0.5)[0]
    cxs=xs.mean() if len(xs) else BW/2
    dx=(BW/2-cxs)*(0.9 if not part2 else 0.5)
    _,m0=place(F[R0],M[R0],s,dx); ys=np.nonzero(m0.max(1)>0.5)[0]; top=ys.min() if len(ys) else BH*0.2
    txt,bold=SH[k][3],SH[k][4] if k in SH else (None,None)
    T=None
    if txt and k in KEEP:
        dd=ImageDraw.Draw(Image.new('L',(10,10))); hw=int(dd.textlength(txt,font=ImageFont.truetype(FB,80))/2)+10
        best=None
        for yc in np.arange(BH*0.15,BH*0.7,8):
          for xc in np.arange(hw+20,BW-hw-20,BW*0.025):
            v=m0[int(yc-30):int(yc+30),int(xc-hw):int(xc+hw)].mean()+0.1*abs(yc-BH*0.3)/BH
            if best is None or v<best[0]: best=(v,yc,xc)
        T=textlayer(txt,None,float(best[2]),float(best[1]),80,allbold=True)
        p=dict(p); p['front']=best[0]>0.45
    elif txt and not part2:
        T=textlayer(txt,None,BW/2,float(np.clip(top+BH*0.07,BH*0.16,BH*0.5)),86,allbold=True)
    elif txt:
        best=None
        dd=ImageDraw.Draw(Image.new('L',(10,10))); fs2=int(min(34,34*470/dd.textlength(txt,font=ImageFont.truetype(FB,34))))
        hw=int(dd.textlength(txt,font=ImageFont.truetype(FB,fs2))/2)+10
        for yc in np.arange(BH*0.25,BH*0.85,6):
          for xc in np.arange(hw+30,BW-hw-30,BW*0.025):
            box=m0[int(yc-16):int(yc+16),int(xc-hw):int(xc+hw)]
            v=box.mean()+0.08*abs(yc-BH*0.55)/BH+0.05*abs(xc-BW/2)/BW
            if best is None or v<best[0]: best=(v,yc,xc)
        T=textlayer(txt,bold,float(best[2]),float(best[1]),fs2)
    for j in range(n):
        g=a+j; f,m=place(F[j],M[j],s,dx)
        if part2: x=bgdark(F[j],M[j]*0,0.22)
        elif k in KEEP: x=bgdark(F[j],M[j]*0,0.5)
        elif k=='s4': x=bgvideo(n)[j].astype(np.float32)
        else: x=np.zeros((BH,BW,3),np.float32)
        if T is not None: x=drawtext(x,T)
        sub,bloom=light_subject(f,m)
        x=x*(1-m[...,None])+sub*m[...,None]+bloom
        if p.get('front') and T is not None: x=drawtext(x,T,0.9)
        if p.get('whip') and j<p['whip']+2:
            q=1-j/(p['whip']+2); x=cv2.blur(x,(int(1+q*24)|1,int(1+q*220)|1))*(1+0.5*q)
            if T is not None: x=drawtext(x,T)     # the word stays sharp while the shot smears in
        if p.get('fadein') and j<p['fadein']: x=x*(j/p['fadein'])
        if p.get('lightbar') and j<p['lightbar']:
            bar=np.exp(-((yy-BH*0.1)/14)**2)*np.exp(-((xx-BW/2)/260)**4); x=x*1.5+255*bar[...,None]*1.5
        if p.get('fadeout'):
            f0,f1=p['fadeout']
            if g>=f0: x=x*max(0,1-(g-f0)/(f1-f0))
        if p.get('tilt'): x=push(x.clip(0,255).astype(np.uint8),1.12+0.04*j/n,6-3*j/n).astype(np.float32)
        yield push(x.clip(0,255).astype(np.uint8),1.0+0.04*j/max(1,n-1))
def hero_block(a,b):
    F,M=load('hero'); s=SCALE['hero']
    _,m0=place(F[8],M[8],s,0); xs=np.nonzero(m0.max(0)>0.5)[0]; dx=BW/2-xs.mean()
    _,m0=place(F[8],M[8],s,dx); top=np.nonzero(m0.max(1)>0.5)[0].min()
    T=None
    for j in range(b-a):
        g=a+j
        if g in WORDS: T=textlayer(WORDS[g],None,BW/2,float(np.clip(top+BH*0.07,BH*0.16,BH*0.5)),86,allbold=True)
        f,m=place(F[j],M[j],s,dx)
        x=np.zeros((BH,BW,3),np.float32); x=drawtext(x,T)
        for k,px,c0,c1,mode in CL:
            if not (c0<=g<c1): continue
            cf,cm=load(k); i=min(g-c0,len(cf)-1)
            ff_,mm=place(cf[i],cm[i],0.5,px*BW)
            if px<0 and k in('c1','c2'): pass
            if mode=='neg': csub=neg(ff_).astype(np.float32)*1.15; mm=mm
            else: csub,_=light_subject(ff_,mm); csub=csub*0.62
            x=x*(1-mm[...,None])+csub*mm[...,None]
        sub,bloom=light_subject(f,m)
        x=x*(1-m[...,None])+sub*m[...,None]+bloom
        yield push(x.clip(0,255).astype(np.uint8),1.0+0.03*j/(b-a))
def render(out):
    ff=subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(FPS),'-i','-',
      '-i','ref_audio.wav','-filter_complex','[1:a]loudnorm=I=-15:TP=-1.5[a]','-map','0:v','-map','[a]','-shortest',
      '-c:v','libx264','-crf','17','-preset','medium','-pix_fmt','yuv420p','-c:a','aac','-b:a','192k','-movflags','+faststart',out],stdin=subprocess.PIPE)
    def put(img):
        fr=np.zeros((H,W,3),np.uint8); fr[Y0:Y0+BH]=grain(img); ff.stdin.write(fr.tobytes())
    first={}
    def nextshot(i):
        for e in TL[i+1:]:
            if e[0]=='shot':
                k='hero' if e[3] in('s6','s7','s8') else e[3]
                if k not in first: first[k]=next(hero_block(130,131)) if k=='hero' else next(shot_frames(k,1,e[1],{},e[1]>=176))
                return first[k]
        return np.zeros((BH,BW,3),np.uint8)
    hero_done=False
    for i,e in enumerate(TL):
        kind,a,b=e[0],e[1],e[2]; n=b-a
        if kind=='black':
            for j in range(n): put(np.zeros((BH,BW,3),np.uint8))
        elif kind=='flash':
            nx=nextshot(i); bl=cv2.blur(cv2.blur(nx,(9,121)),(61,9))
            for j in range(n):
                w=0.86 if n==1 else 0.92-0.4*j/(n-1); put((bl*(1-w)+250*w).astype(np.uint8))
        elif kind=='logo':
            for j in range(n): put(logo_frame(j,n))
        elif e[3] in('s6','s7','s8'):
            if not hero_done:
                for fr in hero_block(130,176): put(fr)
                hero_done=True
        else:
            for fr in shot_frames(e[3],n,a,e[4],a>=176): put(fr)
        print(e[:3],file=sys.stderr,flush=True)
    ff.stdin.close(); ff.wait()
if __name__=='__main__': render(sys.argv[1])
