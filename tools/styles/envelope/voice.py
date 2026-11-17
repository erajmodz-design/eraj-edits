import json, torch, soundfile as sf, numpy as np, subprocess
from fractions import Fraction
from safetensors.torch import load_file
from demucs.htdemucs import HTDemucs
from demucs.apply import apply_model
meta=json.load(open('/opt/demucs_ft/04573f0d.json')); kw=json.loads(meta['kwargs'])
seg=kw['segment']; kw['segment']=Fraction(seg['numerator'],seg['denominator'])
m=HTDemucs(**kw); m.load_state_dict(load_file('/opt/demucs_ft/04573f0d.safetensors')); m.eval()
LINES={'gojo1':(605.1,612.0),'gojo2':(612.8,615.4),'gojo_heaven':(639.0,642.6),'gojo_purple':(688.5,691.2),
       'gojo_last':(762.8,765.4),'toji_nothing':(768.2,770.0),'toji_kid':(781.1,789.0)}
for k,(a,b) in LINES.items():
    subprocess.run(['ffmpeg','-v','error','-y','-ss',str(a),'-to',str(b),'-i','../toji.mp4','-vn','-ar','44100','-ac','2','tmp.wav'])
    x,sr=sf.read('tmp.wav',dtype='float32'); t=torch.from_numpy(x.T)[None]; r=t.mean(1); mu,sd=r.mean(),r.std()
    with torch.no_grad(): o=apply_model(m,(t-mu)/sd,shifts=1,overlap=0.25,progress=False)[0]*sd+mu
    v=o[m.sources.index('vocals')].numpy().T
    n=int(0.04*sr); fade=np.linspace(0,1,n)[:,None]; v[:n]*=fade; v[-n:]*=fade[::-1]
    sf.write(f'v_{k}.wav',v,sr); print(k,round(len(v)/sr,2),flush=True)
