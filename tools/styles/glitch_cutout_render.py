import numpy as np, subprocess, sys, cv2
from tl import P,TL
from masks import frames
FPS=30; BW,BH=1080,608; W,H=1080,1920; Y0=(H-BH)//2
rng=np.random.default_rng(11)
OC={}
def other(k,n):
    if (k,n) not in OC: OC[(k,n)]=frames(k,0,n)
    return OC[(k,n)]
def load(k,o,n):
    d=np.load(f'cache/{k}_{o}_{n}.npz'); return d['f'],d['m'].astype(np.float32)/255
def neg(img,tint=(1.0,0.86,0.86)):
    g=255-cv2.cvtColor(img,cv2.COLOR_RGB2GRAY); g=np.clip(g.astype(np.float32)*0.6+100,0,255)
    return np.clip(g[...,None]*np.array(tint),0,255).astype(np.uint8)
def comp(fg,bg,m): return (fg*m[...,None]+bg*(1-m[...,None])).astype(np.uint8)
RED=np.array([255,31,61],np.uint8); CYAN=np.array([0,200,255],np.uint8)
def tile_row(src,h):
    s=cv2.resize(src,(int(BW*h/BH),h)); row=np.concatenate([s,s[:,::-1]]*4,1); return row
def kaleido(img):
    q=img[:BH//2,:BW//2]; t=np.concatenate([q,q[:,::-1]],1); return np.concatenate([t,t[::-1]],0)
def psych(img,i):
    hsv=cv2.cvtColor(img,cv2.COLOR_RGB2HSV); hsv[...,0]=(hsv[...,0].astype(int)+i*9)%180
    hsv[...,1]=255; hsv[...,2]=np.clip(hsv[...,2].astype(int)*1.3,0,255)
    out=cv2.cvtColor(hsv,cv2.COLOR_HSV2RGB); return (out//48)*48+24
def push(img,s):
    if abs(s-1)<1e-3: return img
    M=cv2.getRotationMatrix2D((BW/2,BH/2),0,s); return cv2.warpAffine(img,M,(BW,BH),borderMode=cv2.BORDER_REFLECT)
STR={'L':None}
def strips(img,srcs,i,k,full=True):
    if STR['L'] is None or i%2==0:
        n=int(2+k*12); L=[]
        for _ in range(n):
            h=int(rng.integers(14,int(24+k*70))); y=int(rng.integers(0,BH-h))
            x0=int(rng.integers(0,BW//3)) if not full else 0; x1=int(rng.integers(2*BW//3,BW)) if not full else BW
            L.append((y,h,x0,x1,int(rng.integers(len(srcs))),int(rng.integers(-60,60))))
        STR['L']=L
    out=img.copy()
    for y,h,x0,x1,o,dx in STR['L']:
        s=srcs[o]; out[y:y+h,x0:x1]=np.roll(s[y:y+h],dx,1)[:,x0:x1]; out[y:y+2,x0:x1]=RED; out[y+h-2:y+h,x0:x1]=RED//2
    return out
def blocks(img,srcs,i):
    out=img.copy()
    for _ in range(14):
        h=int(rng.integers(20,120)); w=int(rng.integers(120,700)); y=int(rng.integers(0,BH-h)); x=int(rng.integers(0,BW-w))
        s=srcs[int(rng.integers(len(srcs)))]
        dx=int(rng.integers(-150,150)); patch=np.roll(s if rng.random()<0.6 else img,dx,1)[y:y+h,x:x+w]
        if rng.random()<0.3: patch=cv2.blur(patch,(31,3))
        out[y:y+h,x:x+w]=patch
    return out
def shape_mask(kind,cx,cy,sz,ang=0):
    m=np.zeros((BH,BW),np.float32)
    if kind=='cross':
        a,b=sz,sz*0.38
        cv2.rectangle(m,(int(cx-b),int(cy-a)),(int(cx+b),int(cy+a)),1,-1)
        cv2.rectangle(m,(int(cx-a),int(cy-a*0.55-b*0.5)),(int(cx+a),int(cy-a*0.55+b*0.9)),1,-1)
    else:
        box=cv2.boxPoints(((cx,cy),(sz*1.4,sz),ang)).astype(np.int32); cv2.fillPoly(m,[box],1)
    return m
def render(out):
    ff=subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(FPS),'-i','-',
      '-i','../build/ref_audio.wav','-filter_complex','[1:a]loudnorm=I=-15:TP=-1.5[a]','-map','0:v','-map','[a]','-shortest',
      '-c:v','libx264','-crf','17','-preset','medium','-pix_fmt','yuv420p','-c:a','aac','-b:a','192k','-movflags','+faststart',out],stdin=subprocess.PIPE)
    for a,b,k,o,fx,p in TL:
        n=b-a; F,M=load(k,o,n)
        O=p.get('o'); Os=[other(x,n) for x in (O if isinstance(O,list) else [O] if O else [])]
        STR['L']=None
        for j in range(n):
            g=a+j; t=j/max(1,n-1); img=F[j]; m=M[j]
            if fx=='stripsbg':
                k2=0.15+0.85*t; st=strips(img,[x[j] for x in Os],j,k2)
                img=comp(img,st,m*(0.85-0.5*t))   # subject stays on top, later strips eat into it
            elif fx=='blocks':
                img=blocks(img,[x[j] for x in Os],j)
            elif fx=='fadein':
                img=(img*(0.35+0.65*min(1,t*1.6))).astype(np.uint8)
            elif fx=='band':
                bg=img.copy(); row=tile_row(Os[0][j],int(BH*0.3)); y=int(BH*0.42)
                bg[y:y+row.shape[0]]=np.roll(row,j*10,1)[:,:BW]; bg[y:y+3]=CYAN; img=comp(img,bg,m)
            elif fx=='rows3':
                bg=img.copy(); h=BH//3
                for r in range(3):
                    row=tile_row(Os[0][j],h); bg[r*h:(r+1)*h]=np.roll(row,(j*14)*(1 if r%2 else -1),1)[:h,:BW]; bg[r*h:r*h+3]=RED
                img=comp(img,bg,m)
                if p.get('dots') and j>=8:
                    cv2.circle(img,(462,212),22,(0,230,255),-1); cv2.circle(img,(618,212),22,(255,40,120),-1)
            elif fx in('cross','invsub'):
                cy=BH*0.33; sm=shape_mask('cross',BW/2,cy,90+40*t if fx=='cross' else 130)
                bg=comp(Os[0][j],img,sm)
                fg=img if fx=='cross' else neg(img,(0.95,0.97,1.0))
                img=comp(fg,bg,m)
            elif fx=='whip':
                k3=int(81*(1-t))|1; img=cv2.blur(img,(k3,1)); img=np.roll(img,int((1-t)*300),1)
            elif fx=='fillflick':
                if (j//3)%2==1 or j>14:
                    o2=Os[0][j]; hsv=cv2.cvtColor(o2,cv2.COLOR_RGB2HSV); hsv[...,0]=(hsv[...,0].astype(int)+j*12)%180
                    fill=cv2.cvtColor(hsv,cv2.COLOR_HSV2RGB)
                    band=np.zeros_like(m); y=int(rng.integers(0,BH//2)); band[y:y+int(rng.integers(80,300))]=1
                    img=comp(fill,img,m*np.maximum(band,(j>14)*0.6))
            elif fx=='fillghost':
                fill=Os[0][j]
                if j<16: img=comp(fill,img,m*0.9)
                else:
                    sh=int((j-16)*-14); gm=np.roll(m,sh,1); ghost=np.roll(img,sh,1)
                    base=comp(fill,img,gm*0.8); img=comp(img,base,m) if j<26 else comp(ghost,img,gm*0.5)
            elif fx=='vslices':
                bg=img.copy(); src=Os[0][j]; w=90
                for x in range(0,BW,w*2): bg[:,x:x+w]=np.roll(src,j*8,0)[:,x:x+w]
                img=comp(img,bg,m)
            elif fx=='none' and p.get('tailstrips') and j>=n-p['tailstrips']:
                img=strips(img,[x[j] for x in Os],j,0.5)
            elif fx=='halfcollage':
                bg=psych(kaleido(Os[0][j]),j); bg[:, :BW//2]=np.roll(Os[0][j],120,1)[:, :BW//2]; bg[:,BW//2-3:BW//2]=CYAN
                img=comp(img,bg,m)
            elif fx=='mirrorbg':
                bg=kaleido(Os[0][j]); img=comp(img,bg,m)
            elif fx=='kaleidoinv':
                img=kaleido(img); img=255-img if (j//2)%2==0 else img
                if j>=n-6:
                    E,EM=load('R',0,6); img=comp(E[j-(n-6)],img,EM[j-(n-6)])
            elif fx=='diag':
                bg=img.copy(); yy,xx=np.mgrid[0:BH,0:BW]; band=((xx+yy+j*25)//110)%3
                for idx,src in enumerate(Os[:2]): bg=np.where((band==idx+1)[...,None],src[j],bg)
                img=comp(img,bg,m)
            elif fx=='smear':
                bg=cv2.blur(img,(121,1)); img=comp(img,bg,np.clip(m*1.2,0,1))
            elif fx=='cardinv':
                if j<11:
                    cm=shape_mask('rect',BW*(0.15+0.06*j),BH*0.45,230,12-j*2)
                    img=comp(img,comp(Os[0][j],img,cm),m)
                else:
                    img=comp(neg(img),img,m)
            elif fx=='card':
                cm=shape_mask('rect',BW*0.42-j*6,BH*0.4,260,-15+j*1.5); img=comp(img,comp(Os[0][j],img,cm),m)
            elif fx=='psych':
                bg=psych(img,j); dark=(img*0.75).astype(np.uint8); img=comp(dark,bg,m)
            img=push(img,1.0+0.05*t)
            if j<3 and fx not in('stripsbg','blocks','fadein') and a not in(0,):
                img=push(img,1.08-0.025*j)
            fr=np.zeros((H,W,3),np.uint8); fr[Y0:Y0+BH]=img; ff.stdin.write(fr.tobytes())
        print(a,k,fx,file=sys.stderr,flush=True)
    ff.stdin.close(); ff.wait()
if __name__=='__main__': render(sys.argv[1])
