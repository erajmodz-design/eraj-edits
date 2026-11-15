import json, subprocess, numpy as np, cv2, onnxruntime as ort, os
jobs=json.load(open('jobs.json'))
seg=ort.InferenceSession('/home/user/montage/models/isnetis.onnx',providers=['CPUExecutionProvider'])
done={}
for j in jobs:
    key=(j['file'],j['src'])
    if os.path.exists(j['out']): continue
    raw=subprocess.run(['ffmpeg','-v','error','-ss',str(j['src']+0.1),'-i',j['file'],'-frames:v','1','-f','rawvideo','-pix_fmt','rgb24','-'],capture_output=True).stdout
    img=np.frombuffer(raw,np.uint8).reshape(1080,1920,3)
    m=cv2.resize(seg.run(None,{'img':(cv2.resize(img,(1024,1024)).astype(np.float32)/255).transpose(2,0,1)[None]})[0][0,0],(1920,1080))
    col=m.sum(0); cx=(col*np.arange(1920)).sum()/col.sum()/1920 if col.sum()>1920*20 else 0.5
    x=int(min(max(cx*1920-540,0),840))
    subprocess.run(['python3','/home/user/eraj-edits/tools/smooth_slowmo.py',j['file'],str(j['src']),str(round(j['src']+j['span'],3)),j['out'],'--crop',f'{x}:1080','--mult',str(j['mult'])],stderr=subprocess.DEVNULL)
    print(j['i'],round(cx,2),j['mult'],flush=True)
print('prep done',flush=True)
