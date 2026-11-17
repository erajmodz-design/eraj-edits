import numpy as np, subprocess, sys, cv2
sys.path.insert(0,'.'); import seg
FPS=30; W,H=1080,1920
SRC={'g':('../gojo.mp4',30000/1001),'t':('../toji.mp4',60000/1001)}
rng=np.random.default_rng(4)
# cuts on the phonk track (frames @30), measured earlier from its reference
SH=[(0,44,'g',156.0,'calm'),(44,88,'g',160.5,'calm'),(88,104,'t',459.8,'vel'),(104,121,'t',479.83,'vel'),
(121,143,'t',500.37,'vel'),(143,175,'g',123.0,'vel'),(175,208,'g',149.03,'vel'),(208,230,'g',215.1,'vel'),
(230,262,'g',262.5,'vel'),(262,279,'g',596.27,'vel'),(279,295,'t',689.07,'vel'),(295,317,'g',549.83,'vel'),
(317,350,'g',114.3,'vel'),(350,371,'t',612.0,'vel'),(371,383,'g',599.73,'vel'),(383,441,'g',592.3,'calm')]
BEATS=[int(round((0.07+0.372*i)*30)) for i in range(40)]
DROPS={88,175,262,317}            # biggest hits: flash + RGB split + punch
def decode(s,t,dur):
    path,fps=SRC[s]
    raw=subprocess.run(['ffmpeg','-v','error','-ss',str(t),'-i',path,'-t',str(dur),'-vf','scale=-2:1080','-f','rawvideo','-pix_fmt','rgb24','-'],capture_output=True).stdout
    return np.frombuffer(raw,np.uint8).reshape(-1,1080,1920,3),fps
def speed_curve(L,kind):
    u=(np.arange(L)+0.5)/L
    if kind=='calm': v=np.full(L,0.7)
    else: v=0.28+3.2*np.abs(2*u-1)**3        # AM velocity: fast in, eased slow middle, fast out
    return v
def centre_x(fr):
    xs=[]
    for i in np.linspace(0,len(fr)-1,4).astype(int):
        m=seg.mask(fr[i][::2,::2]); c=np.nonzero(m.max(0)>0.5)[0]
        xs.append(c.mean()*2 if len(c) else 960)
    return float(np.median(xs))
def shake(g):
    """beat shake: decaying random offset + rotation; returns dx,dy,rot,zoom,blurlen"""
    dx=dy=rot=0; z=1.0; bl=0
    for b in BEATS:
        d=g-b
        if 0<=d<7:
            k=np.exp(-d/2.2); big=b in DROPS
            r=np.random.default_rng(b)
            A=(60 if big else 32)*k
            ang=r.uniform(0,2*np.pi); dx+=A*np.cos(ang+d*1.7); dy+=A*np.sin(ang+d*1.7)
            rot+=(4 if big else 2)*k*np.sin(d*2.1+r.uniform(0,6)); z+=(0.16 if big else 0.06)*k; bl=max(bl,A)
    return dx,dy,rot,z,bl
def frame_at(fr,ft):
    i=min(int(ft),len(fr)-1); j=min(i+1,len(fr)-1); w=ft-int(ft)
    return (fr[i].astype(np.float32)*(1-w)+fr[j].astype(np.float32)*w)
def grade(x):
    x=x/255; x=np.clip((x-0.5)*1.12+0.5,0,1)
    g=x@np.array([0.299,0.587,0.114],np.float32); x=g[...,None]+(x-g[...,None])*1.2
    yy,xx=np.mgrid[0:H,0:W]; vig=1-0.35*(((xx-W/2)/(W*0.75))**2+((yy-H/2)/(H*0.75))**2)
    return np.clip(x*vig[...,None]*255,0,255)
VIG=None
ff=subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(FPS),'-i','-',
   '-i',sys.argv[2],'-filter_complex','[1:a]loudnorm=I=-15:TP=-1.5[a]','-map','0:v','-map','[a]','-shortest',
   '-c:v','libx264','-crf','17','-preset','medium','-pix_fmt','yuv420p','-c:a','aac','-b:a','192k','-movflags','+faststart',sys.argv[1]],stdin=subprocess.PIPE)
yy,xx=np.mgrid[0:H,0:W]; VIG=(1-0.35*(((xx-W/2)/(W*0.75))**2+((yy-H/2)/(H*0.75))**2)).astype(np.float32)
for a,b,s,t,kind in SH:
    L=b-a; v=speed_curve(L,kind); need=v.sum()/FPS+0.3
    fr,fps=decode(s,t,need); cx=1180.0 if (s,t)==('g',156.0) else centre_x(fr)
    x0=int(np.clip(cx*(1920/1080)-W/2,0,3413-W))         # crop window in the 3413x1920 upscaled frame
    st=np.concatenate([[0],np.cumsum(v)])/FPS*fps        # source frame index per output frame
    for j in range(L):
        g=a+j; f0,f1=st[j],st[j+1]
        n=max(1,int(round(f1-f0)))
        img=np.mean([frame_at(fr,f0+(f1-f0)*q/n) for q in range(n)],axis=0) if n>1 else frame_at(fr,f0)  # fast part -> motion blur
        img=cv2.resize(img,(3413,1920))[:,x0:x0+W]
        dx,dy,rot,z,bl=shake(g)
        if j<4: z+=0.10*(1-j/4)                          # punch-in at every cut
        z+=0.04*np.sin(np.pi*j/L)                         # slow smooth push during the shot
        M=cv2.getRotationMatrix2D((W/2,H/2),rot,z); M[0,2]+=dx; M[1,2]+=dy
        img=cv2.warpAffine(img,M,(W,H),borderMode=cv2.BORDER_REFLECT)
        if bl>6:
            k=int(bl*0.5)|1; ang=np.arctan2(dy,dx) if (dx or dy) else 0
            if abs(np.cos(ang))>abs(np.sin(ang)): img=cv2.blur(img,(k,1))
            else: img=cv2.blur(img,(1,k))
        x=img/255; x=np.clip((x-0.5)*1.12+0.5,0,1); gg=x@np.array([0.299,0.587,0.114],np.float32); x=gg[...,None]+(x-gg[...,None])*1.2
        img=x*VIG[...,None]*255
        if a in DROPS and j<6:
            sh=int(18*(1-j/6)); img[...,0]=np.roll(img[...,0],sh,1); img[...,2]=np.roll(img[...,2],-sh,1)
            if j<2: img=img*0.3+255*0.7
        if b==441 and j>L-12: img=img*((L-j)/12)
        ff.stdin.write(np.clip(img,0,255).astype(np.uint8).tobytes())
    print(a,s,t,kind,round(cx),file=sys.stderr,flush=True)
ff.stdin.close(); ff.wait()
