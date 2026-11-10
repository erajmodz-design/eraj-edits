"""Smooth reverse v2 (measured on reference DdIXiiTTvCh): every piece starts as a fast blurred whip and decelerates to
a sharp stop (ease-out speed ramp); pieces alternate forward / rewind; first piece colour, the rest B&W.
Motion blur = average of every source frame the piece passes over in one output frame (so blur follows speed).
Transitions on shot starts depend on the beat: strong beat -> white flash + shake + RGB split; normal -> zoom blur.
usage: python3 tools/reverse2.py plan.json
plan: {"out","music","font"?, "size":[1080,1920], "sources":{id:path}, "beats":[music times], "strong":[times],
       "intro_beats":4, "intro_double_last":2, "intro":[[src,sec],...], "rev":[[src,sec],...],
       "span":0.55, "pieces":4, "ease":3.0}
"""
import subprocess,json,sys,os,numpy as np,cv2
P=json.load(open(sys.argv[1])); W,H=P.get('size',[1080,1920]); SRC=P['sources']; B=P['beats']; M0=B[0]
STRONG=set(round(x,2) for x in P.get('strong',[])); F=lambda t: round((t-M0)*60)
SPAN=P.get('span',0.55); NP=P.get('pieces',4); EASE=P.get('ease',3.0)
def frames(path,st,dur):
    cmd=['ffmpeg','-v','error','-ss',str(st),'-t',str(dur),'-i',path,'-vf',f'fps=60,scale=-2:{H},crop={W}:{H}','-f','rawvideo','-pix_fmt','bgr24','-']
    raw=subprocess.run(cmd,capture_output=True).stdout
    return np.frombuffer(raw,np.uint8).reshape(-1,H,W,3)
def bw(f):
    g=cv2.cvtColor(f,cv2.COLOR_BGR2GRAY).astype(np.float32); g=np.clip((g-128)*1.3+128,0,255).astype(np.uint8)
    return cv2.cvtColor(g,cv2.COLOR_GRAY2BGR)
def zoom(f,z):
    if z<=1.001: return f
    h,w=f.shape[:2]; ch,cw=int(h/z),int(w/z); y,x=(h-ch)//2,(w-cw)//2
    return cv2.resize(f[y:y+ch,x:x+cw],(w,h),interpolation=cv2.INTER_LINEAR)
def zoomblur(f,k):  # radial-ish blur, k in 0..1
    acc=f.astype(np.float32); 
    for z in (1.03,1.06,1.10): acc+=zoom(f,1+(z-1)*k).astype(np.float32)
    return (acc/4).astype(np.uint8)
def rgbsplit(f,px):
    if px<1: return f
    o=f.copy(); o[...,2]=np.roll(f[...,2],px,1); o[...,0]=np.roll(f[...,0],-px,1); return o
def shake(f,px,i):
    if px<1: return f
    M=np.float32([[1,0,px*np.sin(i*2.3)],[0,1,px*np.cos(i*1.7)]]); return cv2.warpAffine(zoom(f,1.04),M,(f.shape[1],f.shape[0]),borderMode=cv2.BORDER_REFLECT)
def transition(out,strong):
    for i in range(min(10,len(out))):
        d=1-i/10
        if strong:
            f=shake(out[i],18*d,i); f=rgbsplit(f,int(14*d))
            if i<4: f=cv2.addWeighted(f,1-0.8*(1-i/4),np.full_like(f,255),0.8*(1-i/4),0)
        else:
            f=zoomblur(out[i],d) if i<6 else out[i]
        out[i]=f
    return out
def rev_shot(path,st,n):
    src=frames(path,st,SPAN+0.15); S=min(len(src)-1,int(SPAN*60))
    cuts=[round(n*p/NP) for p in range(NP+1)]; out=[]
    for p in range(NP):
        N=cuts[p+1]-cuts[p]; fwd=(p%2==0)
        pos=lambda u: S*(1-(1-u)**EASE) if fwd else S*((1-u)**EASE)
        for k in range(N):
            a,b=pos(k/N),pos((k+1)/N); lo,hi=int(min(a,b)),int(np.ceil(max(a,b)))
            fr=src[max(0,lo):min(S,hi)+1].astype(np.float32).mean(0).astype(np.uint8)
            if p==0: fr=zoom(fr,1.14-0.14*(1-(1-k/N)**2))
            else: fr=bw(fr)
            out.append(fr)
    return out
def cut_shot(path,st,n,i):
    src=frames(path,st,n/60+0.1); out=[]
    for k in range(n):
        f=zoom(src[min(k,len(src)-1)],1.18-0.18*(k/n)); f=bw(f) if i%2==0 else f
        if k<4: f=cv2.addWeighted(f,1-0.45*(1-k/4),np.full_like(f,255),0.45*(1-k/4),0)
        out.append(f)
    return out
segs=[]; ib=P.get('intro_beats',4); dl=P.get('intro_double_last',2); it=iter(P['intro'])
for i in range(ib):
    a,b=B[i],B[i+1]
    if i>=ib-dl: m=(a+b)/2; segs+=[('cut',next(it),a,m),('cut',next(it),m,b)]
    else: segs.append(('cut',next(it),a,b))
rv=iter(P['rev'])
for i in range(ib,len(B)-1,2): segs.append(('rev',next(rv),B[i],B[min(i+2,len(B)-1)]))
dur=F(B[-1])/60
enc=subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','bgr24','-s',f'{W}x{H}','-r','60','-i','-',
    '-c:v','libx264','-crf','16','-preset','fast','-pix_fmt','yuv420p','video_tmp.mp4'],stdin=subprocess.PIPE)
for i,(kind,(s,st),a,b) in enumerate(segs):
    n=F(b)-F(a)
    out=cut_shot(SRC[s],st,n,i) if kind=='cut' else transition(rev_shot(SRC[s],st,n),round(a,2) in STRONG)
    for f in out[:n]: enc.stdin.write(f.tobytes())
    for _ in range(n-len(out)): enc.stdin.write(out[-1].tobytes())
    print(i,kind,s,st,n,'strong' if round(a,2) in STRONG else '',flush=True)
enc.stdin.close(); enc.wait()
font=P.get('font',''); brand=f",drawtext=fontfile={font}:text='ERAJ EDITZ':fontsize=34:fontcolor=0xff1f3d@0.85:x=(w-text_w)/2:y=h-140" if font else ""
subprocess.run(['ffmpeg','-v','error','-y','-i','video_tmp.mp4','-ss',str(M0),'-t',f'{dur:.3f}','-i',P['music'],'-filter_complex',
 f"[0:v]eq=contrast=1.08:saturation=1.1:gamma=1.15,noise=alls=5:allf=t,vignette=PI/5,fade=out:st={dur-0.5:.3f}:d=0.5{brand},format=yuv420p[v];"
 f"[1:a]afade=t=out:st={dur-0.7:.3f}:d=0.7,loudnorm=I=-15:TP=-1:LRA=11[a]",'-map','[v]','-map','[a]','-c:v','libx264','-crf','17','-r','60',
 '-c:a','aac','-b:a','256k','-movflags','+faststart',P['out']],check=True)
os.remove('video_tmp.mp4'); print('ok',len(segs),'segments',round(dur,2),'s ->',P['out'])
