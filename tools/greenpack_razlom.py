import numpy as np,cv2,subprocess
W,H,FPS=1920,1080,25; G=(0,255,0); RED=(61,31,255); WH=(255,255,255)
B=[0.81,1.60,2.37,3.13,3.92,4.69,5.48,6.25,6.97,7.76,8.57,9.33,10.10,10.87,11.66,12.42,13.21,13.96,14.74,15.56,16.30,17.11,17.86,18.62,19.41,20.20,20.97,21.78,22.50,23.29,24.06,24.80,25.59,26.38,27.14,27.91,28.68,29.47,30.23,30.95,31.76]
DROP=24.80; STRONG={27.91,29.47,30.95}; END=31.76+0.77*2
font='/home/user/montage/fonts/Unbounded-Black.ttf'
def last_beat(t): bs=[b for b in B if b<=t]; return (bs[-1],len(bs)) if bs else (None,0)
def line(img,p1,p2,col,th): cv2.line(img,p1,p2,col,th,cv2.LINE_AA)
def counts(nb):  # strips before drop: beat 2 -> 2, then doubles every 2 beats up to 16
    if nb<2: return 1
    return min(16,2**(1+(nb-2)//4))
frames=[]; rng=np.random.default_rng(3)
shards=[(rng.uniform(0,W),rng.uniform(0,H),rng.uniform(-900,900),rng.uniform(-700,700),rng.uniform(30,120)) for _ in range(40)]
N=int(END*FPS)
for i in range(N):
    t=i/FPS; img=np.full((H,W,3),G,np.uint8); lb,nb=last_beat(t); dt=(t-lb) if lb else 9
    if t<1.60:   # crack grows
        k=t/1.60; x=int(W*0.5); pts=[(x+int(25*np.sin(j*1.7)),int(H*j/12)) for j in range(13)]
        m=max(2,int(13*k)); 
        for a,b in zip(pts[:m-1],pts[1:m]): line(img,a,b,RED,4)
    elif t<DROP:
        n=counts(nb); jit=0
        pre=t>B[B.index(DROP)-2]
        for s in range(1,n):
            x=int(W*s/n)
            if pre: x+=int(8*np.sin(t*60+s))
            line(img,(x,0),(x,H),WH,5); line(img,(x+3,0),(x+3,H),RED,2)
            if pre: line(img,(x-8,0),(x-8,H),(255,255,0),2)
        if dt<0.12:  # flash along the new lines
            a=1-dt/0.12
            for s in range(1,n):
                x=int(W*s/n); cv2.rectangle(img,(x-int(30*a),0),(x+int(30*a),H),WH,-1)
        cv2.putText(img,f"x{n}",(60,H-60),cv2.FONT_HERSHEY_SIMPLEX,1.6,WH,4,cv2.LINE_AA)
        cv2.putText(img,f"x{n}",(60,H-60),cv2.FONT_HERSHEY_SIMPLEX,1.6,RED,2,cv2.LINE_AA)
    else:
        d=t-DROP
        if d<0.12: img[:]=WH
        elif d<0.5:
            r=int(1400*(d-0.12)/0.38); cv2.circle(img,(W//2,H//2),r,RED,18,cv2.LINE_AA)
        # wave: lines sweep right on the beat, back left on the half-beat
        if t<B[-1]:
            n=8; hor=lb in STRONG; ph=(dt/0.766)
            off=(ph*2 if ph<0.5 else (1-ph)*2)
            for s in range(n):
                if hor:
                    y=int((s+off)*H/n)%H; line(img,(0,y),(W,y),WH,4); line(img,(0,y+3),(W,y+3),RED,2)
                else:
                    x=int((s+off)*W/n)%W; line(img,(x,0),(x,H),WH,4); line(img,(x+3,0),(x+3,H),RED,2)
            if lb in STRONG and dt<0.3:
                y=int(H*0.5+300*np.sin(dt*10)); cv2.rectangle(img,(0,y-18),(W,y+18),RED,-1)
        else:   # finale: shards fly out
            e=t-B[-1]
            for x,y,vx,vy,sz in shards:
                cx,cy=int(x+vx*e),int(y+vy*e); pts=np.array([(cx,cy),(cx+int(sz),cy+int(sz*0.3)),(cx+int(sz*0.4),cy+int(sz))],np.int32)
                cv2.fillPoly(img,[pts],WH); cv2.polylines(img,[pts],True,RED,2,cv2.LINE_AA)
    frames.append(img)
p=subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','bgr24','-s',f'{W}x{H}','-r',str(FPS),'-i','-',
 '-vf',f"drawtext=fontfile={font}:text='ERAJ EDITZ':fontsize=120:fontcolor=white:borderw=8:bordercolor=0x3d1fff:x=(w-text_w)/2:y=(h-text_h)/2:alpha='if(lt(t,{B[-1]+0.3}),0,min(1,(t-{B[-1]+0.3})/0.4))'",
 '-c:v','libx264','-crf','14','-preset','medium','-pix_fmt','yuv420p','razlom_green.mp4'],stdin=subprocess.PIPE)
for f in frames: p.stdin.write(f.tobytes())
p.stdin.close(); p.wait(); print('ok',N,'frames')
