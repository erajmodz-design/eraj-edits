"""Edit in the style of reel DfHTPXuyFH7 (4:5, 30 fps, two identical halves of ~4.97 s).
Shots per half: whip-in + green iris wipe | B&W/colour flicker + red eye flare | white glow outline + reverse
| pink shard burst + tracking HUD | white light streak across the eyes | magenta zigzag wipe | over-exposed finish.
usage: python3 tools/style_dfhtp.py source.mp4 out.mp4 '{"grin":18.2,"face":6.5,"move":21.2,"cover":12.1,"eyes":33.1,"finish":31.6}'
optional 4th arg: JSON {"flare":[x,y],"streak_y":0.33,"hud":[x,y,w,h]} as fractions of the frame.
"""
import sys,json,subprocess,numpy as np,cv2
SRC,OUT=sys.argv[1],sys.argv[2]; T=json.loads(sys.argv[3]); O=json.loads(sys.argv[4]) if len(sys.argv)>4 else {}
W,H,FPS=1080,1350,30; rng=np.random.default_rng(7)
def frames(st,dur,speed=1.0):
    vf=f"setpts=PTS/{speed},fps={FPS},scale=-2:{H},crop={W}:{H}"
    raw=subprocess.run(['ffmpeg','-v','error','-ss',str(st),'-t',str(dur*speed+0.2),'-i',SRC,'-vf',vf,'-f','rawvideo','-pix_fmt','bgr24','-'],capture_output=True).stdout
    a=np.frombuffer(raw,np.uint8).reshape(-1,H,W,3); return [a[min(i,len(a)-1)].copy() for i in range(int(round(dur*FPS)))]
def bw(f): g=cv2.cvtColor(f,cv2.COLOR_BGR2GRAY); g=cv2.convertScaleAbs(g,alpha=1.3,beta=-38); return cv2.cvtColor(g,cv2.COLOR_GRAY2BGR)
def zoom(f,z):
    if z<=1.001: return f
    ch,cw=int(H/z),int(W/z); y,x=(H-ch)//2,(W-cw)//2; return cv2.resize(f[y:y+ch,x:x+cw],(W,H))
def whip(f,k):  # directional + zoom blur, k 0..1
    if k<=0: return f
    ks=max(1,int(60*k)); kern=np.zeros((1,ks),np.float32); kern[0]=1/ks
    g=cv2.filter2D(f,-1,kern); return cv2.addWeighted(g,0.6,zoom(f,1+0.12*k),0.4,0)
def screen(a,b): return (255-(255-a.astype(np.uint16))*(255-b.astype(np.uint16))//255).astype(np.uint8)
def glow(mask,color,s1=3,s2=18,gain=1.6):
    m=mask.astype(np.float32)/255; g=cv2.GaussianBlur(m,(0,0),s1)+cv2.GaussianBlur(m,(0,0),s2)*gain
    return np.clip(g[...,None]*np.array(color,np.float32),0,255).astype(np.uint8)
out=[]
def add(fs): out.extend(fs)
# 1 grin: whip in, punch zoom, green iris wipe on the last 5 frames
s=frames(T['grin'],0.62)
for i,f in enumerate(s):
    f=zoom(f,1.12-0.12*min(1,i/8)); f=whip(f,max(0,1-i/5))
    if i>=len(s)-5:
        k=(i-(len(s)-5)+1)/5; r=int(np.hypot(W,H)/2*(1-0.55*k))
        m=np.zeros((H,W),np.uint8); cv2.circle(m,(W//2,H//2),r,255,-1)
        ring=glow(cv2.circle(np.zeros((H,W),np.uint8),(W//2,H//2),r,255,22),(80,255,60),4,30,1.0)
        bg=np.full_like(f,(60,235,40)); f=np.where(m[...,None]>0,f,bg); f=screen(f,ring)
    s[i]=f
add(s)
# 2 face: B&W/colour flicker every 3 frames + red flare, whip in with green fade-out border
s=frames(T['face'],0.62); fx,fy=O.get('flare',[0.47,0.34])
for i,f in enumerate(s):
    f=zoom(f,1.10-0.10*i/len(s)); f=bw(f) if (i//3)%2==1 else f
    if i<3: f=cv2.addWeighted(f,0.6+0.13*i,np.full_like(f,(60,235,40)),0.4-0.13*i,0)
    fl=np.zeros((H,W),np.uint8); c=(int(fx*W),int(fy*H)); cv2.circle(fl,c,10,255,-1)
    cv2.line(fl,(c[0]-90,c[1]),(c[0]+90,c[1]),255,3); cv2.line(fl,(c[0],c[1]-60),(c[0],c[1]+60),255,3)
    f=screen(f,glow(fl,(40,40,255),3,16,1.4*(0.7+0.3*np.sin(i)))); f=whip(f,0.25 if i%4==0 else 0)
    s[i]=f
add(s)
# 3 move: white glow outline, forward / rewind / forward with ease-out
src=frames(T['move'],0.9); n=int(round(1.09*FPS)); parts=[n//3,n//3,n-2*(n//3)]; S=len(src)-1
for p,N in enumerate(parts):
    for k in range(N):
        u=(k+1)/N; pos=S*(1-(1-u)**3) if p%2==0 else S*(1-u)**3
        lo=int(pos); f=src[min(S,lo)]
        e=cv2.Canny(cv2.GaussianBlur(cv2.cvtColor(f,cv2.COLOR_BGR2GRAY),(5,5),0),60,140); e=cv2.dilate(e,np.ones((3,3)))
        f=cv2.convertScaleAbs(f,alpha=0.85,beta=10); f=screen(f,glow(e,(255,255,255),2,14,1.3))
        out.append(whip(f,max(0,0.6-k/4)) if k<3 else f)
# 4 cover: pink over-exposure entry, shard burst from the centre, tracking HUD
s=frames(T['cover'],0.75); n=len(s); hx,hy,hw,hh=O.get('hud',[0.36,0.30,0.28,0.30])
sh=[(rng.uniform(0,2*np.pi),rng.uniform(250,900),rng.uniform(22,60),rng.uniform(0,np.pi)) for _ in range(170)]
for i,f in enumerate(s):
    t=i/n
    if i<5: f=cv2.addWeighted(whip(f,1-i/5),0.45+0.1*i,np.full_like(f,(220,170,255)),0.55-0.1*i,0)
    lay=np.zeros((H,W),np.uint8)
    for a,sp,sz,rot in sh:
        d=sp*(t**0.6); x,y=int(W/2+np.cos(a)*d),int(H*0.4+np.sin(a)*d)
        cv2.ellipse(lay,(x,y),(int(sz),int(sz*0.35)),np.degrees(a+rot),0,360,255,-1)
    pk=glow(lay,(225,150,255),1,9,1.3); f=screen(f,pk)
    if 4<i<n-3:
        x0,y0=int(hx*W),int(hy*H); cv2.rectangle(f,(x0,y0),(x0+int(hw*W),y0+int(hh*H)),(255,255,255),2)
        for j in range(4):
            bx,by=x0+rng.integers(-60,int(hw*W)),y0+rng.integers(-40,int(hh*H)); cv2.rectangle(f,(bx,by),(bx+46,by+46),(80,80,255),1)
            cv2.putText(f,f"x: {bx} y: {by}",(bx+50,by+14),cv2.FONT_HERSHEY_SIMPLEX,0.45,(255,255,255),1,cv2.LINE_AA)
    s[i]=f
add(s)
# 5 eyes: whip in, white light streak across the eyes
s=frames(T['eyes'],0.49); sy=O.get('streak_y',0.33)
for i,f in enumerate(s):
    f=whip(f,max(0,1-i/4)); m=np.zeros((H,W),np.uint8)
    cv2.line(m,(0,int(sy*H)),(W,int(sy*H)),255,4); cv2.circle(m,(int(0.42*W),int(sy*H)),14,255,-1); cv2.circle(m,(int(0.58*W),int(sy*H)),14,255,-1)
    s[i]=screen(cv2.convertScaleAbs(f,alpha=0.9,beta=-8),glow(m,(255,250,240),3,26,1.8*(0.8+0.2*np.cos(i*1.3))))
add(s)
# 6 magenta zigzag wipe (4 frames) over the last eyes frame
last=out[-1]
for i in range(4):
    f=last.copy(); k=(i+1)/4; m=np.zeros((H,W),np.uint8); step=90; amp=int(W*0.5*k)
    pts_l=[(0,0)]+[(amp+(40 if j%2 else -40),j*step) for j in range(H//step+2)]+[(0,H)]
    pts_r=[(W,0)]+[(W-amp+(40 if j%2 else -40),j*step) for j in range(H//step+2)]+[(W,H)]
    cv2.fillPoly(m,[np.array(pts_l,np.int32),np.array(pts_r,np.int32)],255)
    out.append(np.where(m[...,None]>0,np.full_like(f,(220,40,255)),f))
# 7 finish: over-exposed, slower
s=frames(T['finish'],1.25,speed=0.75)
for i,f in enumerate(s):
    f=cv2.convertScaleAbs(f,alpha=1.05,beta=55); f=cv2.addWeighted(f,0.85,cv2.GaussianBlur(f,(0,0),8),0.25,0)
    if i<3: f=np.where(np.zeros((H,W,1),bool),f,cv2.addWeighted(f,0.5,np.full_like(f,(220,40,255)),0.5*(1-i/3),0))
    s[i]=f
add(s)
half=out; full=half+[f.copy() for f in half]
enc=subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','bgr24','-s',f'{W}x{H}','-r',str(FPS),'-i','-',
  '-vf','noise=alls=4:allf=t,format=yuv420p','-c:v','libx264','-crf','17','-preset','medium','-movflags','+faststart',OUT],stdin=subprocess.PIPE)
for f in full: enc.stdin.write(f.tobytes())
enc.stdin.close(); enc.wait(); print('ok',len(full),'frames',round(len(full)/FPS,2),'s')
