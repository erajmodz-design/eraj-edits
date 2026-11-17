import subprocess,numpy as np,cv2,json
W,H=320,180
raw=subprocess.run(['ffmpeg','-v','error','-i','ref.mp4','-vf',f'scale={W}:{H}','-f','rawvideo','-pix_fmt','gray','-'],capture_output=True).stdout
a=np.frombuffer(raw,np.uint8).reshape(-1,H,W)
n=len(a); band=a[:,14:166]   # skip letterbox lines
S=np.array([cv2.Laplacian(f,cv2.CV_32F).var() for f in band])
B=band.reshape(n,-1).mean(1)
d=np.r_[0,np.abs(np.diff(band.astype(np.float32),axis=0)).mean((1,2))]
win=(np.hanning(W)[None,:]*np.hanning(152)[:,None]).astype(np.float32)
sh=[(0,0)]
for i in range(1,n):
    (dx,dy),r=cv2.phaseCorrelate(band[i-1].astype(np.float32),band[i].astype(np.float32),win)
    sh.append((dx,dy) if r>0.08 else (0,0))
sh=np.array(sh)
json.dump({'S':S.tolist(),'B':B.tolist(),'d':d.tolist(),'sh':sh.tolist()},open('meas.json','w'))
print(n)
