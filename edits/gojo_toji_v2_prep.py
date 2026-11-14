import json, subprocess, numpy as np, cv2, onnxruntime as ort, os
jobs=json.load(open('jobs.json')); plan=json.load(open('plan.json'))
seg=ort.InferenceSession('/home/user/montage/models/isnetis.onnx',providers=['CPUExecutionProvider'])
for j in jobs:
    s=plan['shots'][j['i']]
    if os.path.exists(j['out']): continue
    if j['cx'] is None:
        raw=subprocess.run(['ffmpeg','-v','error','-ss',str(j['src']+0.2),'-i',j['file'],'-frames:v','1','-f','rawvideo','-pix_fmt','rgb24','-'],capture_output=True).stdout
        img=np.frombuffer(raw,np.uint8).reshape(1080,1920,3)
        m=cv2.resize(seg.run(None,{'img':(cv2.resize(img,(1024,1024)).astype(np.float32)/255).transpose(2,0,1)[None]})[0][0,0],(1920,1080))
        col=m.sum(0); cx=(col*np.arange(1920)).sum()/col.sum()/1920 if col.sum()>1920*5 else 0.5
    else: cx=j['cx']
    x=int(min(max(cx*1920-540,0),840))
    sp=[s.get('speed',1.0)]+s.get('remap',[])+([0.2] if 'pingpong' in s else [])
    mult=3 if min(sp)<0.5 else 2
    subprocess.run(['python3','/home/user/eraj-edits/tools/smooth_slowmo.py',j['file'],str(j['src']),str(round(j['src']+j['span'],3)),j['out'],'--crop',f'{x}:1080','--mult',str(mult)],stderr=subprocess.DEVNULL)
    print(j['i'],round(cx,2),mult,flush=True)
print('prep done')
