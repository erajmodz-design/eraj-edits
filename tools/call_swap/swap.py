import cv2, json, numpy as np, sys, subprocess
sys.path.insert(0,'../call')
import sprites
sprites.CROPS['toji']=('26bfe9df',(250,235,380))
from PIL import Image
import sprites2
sprites2.CROPS=sprites.CROPS
MAP={'A':'mahoraga','B':'sukuna','C':'itadori','D':'toji','E':'gojo'}
GAMMA={'mahoraga':0.6,'sukuna':0.85,'itadori':0.72,'gojo':1.05,'toji':0.7}
SPR={}
for k,n in MAP.items():
    im=sprites2.avatar(n)
    SPR[k]=np.asarray(im).astype(np.float32)/255
fin=json.load(open('final.json')); N=323
pos={k:{} for k in MAP}
for i in range(N):
    for k,x,y,r in fin[str(i)]: pos[k][i]=(x,y,r)
from scipy.signal import savgol_filter
for k in pos:
    fs=sorted(pos[k])
    runs=[];cur=[]
    for f in fs:
        if cur and f!=cur[-1]+1: runs.append(cur);cur=[]
        cur.append(f)
    if cur: runs.append(cur)
    for run in runs:
        if len(run)<9: continue
        a=np.array([pos[k][f] for f in run])
        b=savgol_filter(a,9,2,axis=0)
        for f,v in zip(run,b): pos[k][f]=tuple(v)
# reference brightness per identity from clean template frames
TF={'A':30,'B':96,'C':126,'D':156,'E':312}
def inner_mean(img,x,y,r):
    m=np.zeros(img.shape[:2],np.uint8); cv2.circle(m,(int(x),int(y)),max(1,int(r*0.8)),1,-1)
    v=img[m>0]; return float(v.mean()) if len(v) else None
G={}
for k,f in TF.items():
    g=cv2.imread(f'fr/{f+1:04d}.png',0).astype(np.float32); G[k]=inner_mean(g,*pos[k][f])
def mkkernel(vx,vy):
    L=max(1,int(round(np.hypot(vx,vy))))
    if L<2: return None
    k=np.zeros((L*2+1,L*2+1),np.float32); c=L
    cv2.line(k,(int(c-vx/2),int(c-vy/2)),(int(c+vx/2),int(c+vy/2)),1,1)
    return k/k.sum()
only=[int(a) for a in sys.argv[2:]]
p=None if only else subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','bgr24','-s','1080x1080','-r','60','-i','-',
   '-c:v','libx264','-preset','slow','-crf','14','-pix_fmt','yuv420p','-movflags','+faststart',sys.argv[1]],stdin=subprocess.PIPE)
for i in (only or range(N)):
    fr=cv2.imread(f'fr/{i+1:04d}.png').astype(np.float32)/255
    g=cv2.cvtColor((fr*255).astype(np.uint8),cv2.COLOR_BGR2GRAY).astype(np.float32)
    items=[]
    for k in MAP:
        if i not in pos[k]: continue
        x,y,r=pos[k][i]
        if r<5: continue
        pv=pos[k].get(i-1); nv=pos[k].get(i+1); vx=vy=0
        if pv and nv: vx=(nv[0]-pv[0])/2; vy=(nv[1]-pv[1])/2
        elif nv: vx,vy=nv[0]-x,nv[1]-y
        elif pv: vx,vy=x-pv[0],y-pv[1]
        items.append((k,x,y,r,vx,vy))
    # 1) measure green ring + brightness on the original, 2) erase old discs
    hsv=fr
    mask=np.zeros((1080,1080),np.uint8); info={}
    for k,x,y,r,vx,vy in items:
        ann=np.zeros((1080,1080),np.uint8)
        cv2.circle(ann,(int(x),int(y)),int(r*1.14),1,-1); cv2.circle(ann,(int(x),int(y)),int(r*0.93),0,-1)
        b,gg,rr=fr[...,0],fr[...,1],fr[...,2]
        green=((gg-rr>0.15)&(gg-b>0.08)&(ann>0)).sum()/max(1,ann.sum())
        info[k]=(min(1,green*9), inner_mean(g,x,y,r))
        m=np.zeros((1080,1080),np.uint8)
        L=int(np.hypot(vx,vy)*1.6)+1
        for t_ in np.linspace(-0.5,0.5,max(2,L//3)):
            cv2.circle(m,(int(x+vx*t_*1.8),int(y+vy*t_*1.8)),int(r*1.32)+4,1,-1)
        mask|=m
    if mask.any():
        # catch every leftover of the old discs: anything that differs from the smooth background inside the avatar row
        keep=1-mask.astype(np.float32)[...,None]
        bg0=cv2.GaussianBlur(fr*keep,(0,0),45)/np.maximum(cv2.GaussianBlur(keep,(0,0),45)[...,None],1e-3)
        dev=(np.abs(fr-bg0).max(2)>0.07).astype(np.uint8)
        ys=[(y-1.7*r,y+1.7*r) for k,x,y,r,vx,vy in items]
        band=np.zeros_like(dev); band[max(0,int(min(a for a,b in ys))):int(max(b for a,b in ys)),:]=1
        dev=cv2.dilate(dev*band,np.ones((15,15),np.uint8))
        mask|=dev
        mk=mask.astype(np.float32)[...,None]
        keep=1-mk
        sm=cv2.GaussianBlur(fr*keep,(0,0),45); sw=cv2.GaussianBlur(keep,(0,0),45)[...,None]
        bg=sm/np.maximum(sw,1e-3)
        mk=cv2.GaussianBlur(mk,(0,0),3)[...,None] if mk.ndim==2 else cv2.GaussianBlur(mk[...,0],(0,0),3)[...,None]
        fr=fr*(1-mk)+bg*mk
    for k,x,y,r,vx,vy in items:
        R=r*1.025; d=max(4,int(round(2*R)))
        s=cv2.resize(SPR[k],(d,d),interpolation=cv2.INTER_AREA if d<560 else cv2.INTER_CUBIC)
        rgb=s[...,:3][...,::-1].copy(); al=s[...,3:4].copy()
        ga,im_=info[k]
        if im_ is not None and G[k]: rgb*=np.clip(im_/G[k],0.05,1.4)
        M=int(abs(vx)+abs(vy))+int(r*0.3)+6
        cw=d+2*M; can=np.zeros((cw,cw,3),np.float32); ca=np.zeros((cw,cw,1),np.float32)
        # soft outer glow like the reference
        gl=np.zeros((cw,cw),np.float32); cv2.circle(gl,(cw//2,cw//2),int(R*1.02),1,-1)
        gl=cv2.GaussianBlur(gl,(0,0),max(2,r*0.08))*0.35
        can+=gl[...,None]*np.array([0.85,0.82,0.78],np.float32); ca+=gl[...,None]
        if ga>0.05:
            ring=np.zeros((cw,cw),np.float32)
            cv2.circle(ring,(cw//2,cw//2),int(r*1.06),1,max(2,int(r*0.045)))
            glow=cv2.GaussianBlur(ring,(0,0),max(1.5,r*0.03))
            rr_=np.clip(ring+glow*0.8,0,1)*ga
            col=np.array([0.38,0.92,0.30],np.float32)
            can=can*(1-rr_[...,None])+col*rr_[...,None]; ca=np.maximum(ca,rr_[...,None])
        sub=can[M:M+d,M:M+d]; sa=ca[M:M+d,M:M+d]
        can[M:M+d,M:M+d]=sub*(1-al)+rgb*al; ca[M:M+d,M:M+d]=np.maximum(sa,al)
        ker=mkkernel(vx,vy)
        if ker is not None:
            can=cv2.filter2D(can,-1,ker); ca=cv2.filter2D(ca,-1,ker)[...,None]
        x0=int(round(x-cw/2)); y0=int(round(y-cw/2))
        X0,Y0=max(0,x0),max(0,y0); X1,Y1=min(1080,x0+cw),min(1080,y0+cw)
        if X1<=X0 or Y1<=Y0: continue
        cs=can[Y0-y0:Y1-y0,X0-x0:X1-x0]; cal=np.clip(ca[Y0-y0:Y1-y0,X0-x0:X1-x0],0,1)
        fr[Y0:Y1,X0:X1]=fr[Y0:Y1,X0:X1]*(1-cal)+cs
    out=(np.clip(fr,0,1)*255).astype(np.uint8)
    if only: cv2.imwrite(f'o{i}.jpg',out)
    else: p.stdin.write(out.tobytes())
if p: p.stdin.close(); p.wait()
