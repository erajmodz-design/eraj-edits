import subprocess,json,os,numpy as np,cv2
FPS=25; W,H=1080,1920; BX='bx.mp4'; S='/home/user/montage/src/'
beats=[0.81,1.60,2.37,3.13,3.92,4.69,5.48,6.25,6.97,7.76,8.57,9.33,10.10,10.87,11.66,12.42,13.21,13.96,14.74,15.56,16.30,17.11,17.86,18.62,19.41,20.20,20.97,21.78,22.50,23.29,24.06,24.80,25.59,26.38,27.14,27.91,28.68,29.47,30.23,30.95,31.76,32.55,33.34,34.11,34.88,35.67,36.43,37.20,37.99,38.75,39.52]
half=sorted(beats+[(a+b)/2 for a,b in zip(beats,beats[1:])])
cuts=[0.68,1.72,2.04,3.20,3.88,5.48,6.72,9.08,9.40,9.72,10.12,11.40,13.04,13.36,13.60,15.04,15.88,16.32,16.64,17.40,19.96,21.60,21.92,22.72,23.52,24.28,25.44,25.84,26.24,26.68,27.52,28.00,28.60]
snap=lambda c: min(half,key=lambda x:abs(x-c))
O=[0.0]+cuts+[30.36]; T=[0.0]+[snap(c) for c in cuts]+[30.23]
segs=[(O[i],O[i+1],T[i],T[i+1]) for i in range(len(O)-1) if T[i+1]>T[i]+0.01]
F=lambda t: round(t*FPS)
# replacements on the target timeline (dark parts, repeats, the drop)
REP=[(7.76,8.95,'n1',54.0,False),(10.10,11.27,'n1',85.8,False),(19.80,20.97,'n1',146.2,False),
     (24.80,25.59,'d48',21.0,True),(26.38,27.14,'n1',137.3,False),(27.14,27.91,'bt',77.6,False)]
SRC={'n1':S+'n1.mp4','d48':S+'d48.mp4','bt':S+'bt.mp4','v2':S+'v2_6mb.mp4'}
def subject_x(path,st,dur):
    raw=subprocess.run(['ffmpeg','-v','error','-ss',str(st),'-t',str(max(dur,0.2)),'-i',path,'-vf','fps=4,scale=480:270,format=gray','-f','rawvideo','-'],capture_output=True).stdout
    a=np.frombuffer(raw,np.uint8).reshape(-1,270,480).astype(np.float32)
    if len(a)==0: return 0.5
    e=np.zeros(480)
    for f in a:
        gx=cv2.Sobel(f,cv2.CV_32F,1,0); gy=cv2.Sobel(f,cv2.CV_32F,0,1); m=np.hypot(gx,gy)+0.5*f
        e+=m.sum(0)
    win=int(480*(W/(1920*H/1080)))  # crop width in this scale (~152 px)
    cs=np.convolve(e,np.ones(win),'valid'); x=int(np.argmax(cs))+win/2
    # pull 30% toward centre so cuts don't jump around
    return float(np.clip(0.7*x/480+0.3*0.5,win/960,1-win/960))
def render(path,st,srcdur,n,out,xc,extra=''):
    sw=round(1920*H/1080)  # 3413
    x0=int(np.clip(xc*sw-W/2,0,sw-W))
    sp=(n/FPS)/srcdur
    vf=f"setpts={sp:.5f}*(PTS-STARTPTS),fps={FPS},scale=-2:{H},crop={W}:{H}:{x0}:0{extra}"
    r=subprocess.run(['ffmpeg','-v','error','-y','-ss',f'{st:.3f}','-t',f'{srcdur+0.3:.3f}','-i',path,'-vf',vf+',format=yuv420p','-frames:v',str(n),'-an','-c:v','libx264','-crf','16','-preset','fast',out],capture_output=True,text=True)
    if r.returncode: raise SystemExit(out+r.stderr[-400:])
os.makedirs('seg',exist_ok=True); lst=[]; k=0
# build a list of target pieces: walk the target timeline and split original segments around replacements
pieces=[]
for a,b,A,B in segs:
    cur=A
    for (ra,rb,*_) in REP:
        if rb<=cur or ra>=B: continue
        if ra>cur: pieces.append(('orig',a+(cur-A)*(b-a)/(B-A),(ra-cur)*(b-a)/(B-A),cur,ra))
        cur=max(cur,rb)
    if cur<B-0.001: pieces.append(('orig',a+(cur-A)*(b-a)/(B-A),(B-cur)*(b-a)/(B-A),cur,B))
for ra,rb,s,st,drop in REP: pieces.append(('rep',(s,st,drop),rb-ra,ra,rb))
pieces.sort(key=lambda p:p[3])
for kind,src,dur,A,B in pieces:
    n=F(B)-F(A)
    if n<=0: continue
    out=f'seg/p{k:03d}.mp4'; k+=1
    if kind=='orig':
        xc=subject_x(BX,src,dur); render(BX,src,dur,n,out,xc)
    else:
        s,st,drop=src; xc=subject_x(SRC[s],st,dur)
        fl=",eq=brightness='if(lt(t,0.16),0.8*(1-t/0.16),0)':eval=frame" if drop else ",eq=brightness='if(lt(t,0.06),0.35,0)':eval=frame"
        render(SRC[s],st,dur,n,out,xc,f",eq=contrast=1.1:saturation=1.1:gamma=1.1{fl}")
    lst.append(f"file '{os.path.basename(out)}'")
open('seg/list.txt','w').write('\n'.join(lst))
print('pieces',len(lst),'end',pieces[-1][4])
