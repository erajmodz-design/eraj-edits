"""Find tempo, beats, strong beats and energy sections of a track.
usage: python3 beats.py track.mp3 [--from 12 --to 52] > beats.json
Prints JSON: tempo, beats, strong (top 30% onset), drops (biggest low-end jumps), per-second rms/low-end.
"""
import sys,json,argparse,numpy as np,librosa
p=argparse.ArgumentParser(); p.add_argument('track'); p.add_argument('--from',dest='a',type=float,default=0); p.add_argument('--to',dest='b',type=float,default=1e9)
o=p.parse_args()
y,sr=librosa.load(o.track,sr=22050,mono=True)
tempo,beats=librosa.beat.beat_track(y=y,sr=sr,units='time')
oenv=librosa.onset.onset_strength(y=y,sr=sr,hop_length=256)
st=np.array([oenv[min(len(oenv)-1,int(x*sr/256))] for x in beats])
S=np.abs(librosa.stft(y,hop_length=512)); f=librosa.fft_frequencies(sr=sr); low=S[f<150].mean(0)
rms=librosa.feature.rms(y=y,hop_length=512)[0]; t=librosa.times_like(rms,sr=sr,hop_length=512)
sec=[{'s':s,'rms':round(float(20*np.log10(rms[(t>=s)&(t<s+1)].mean()+1e-9)),1),'low':round(float(20*np.log10(low[(t>=s)&(t<s+1)].mean()+1e-9)),1)} for s in range(int(t[-1])+1)]
lows=[x['low'] for x in sec]; jumps=sorted(range(1,len(lows)),key=lambda i:lows[i]-lows[i-1],reverse=True)[:4]
sel=lambda xs:[round(float(x),2) for x in xs if o.a<=x<=o.b]
print(json.dumps({'tempo':round(float(np.atleast_1d(tempo)[0]),1),'beats':sel(beats),
 'strong':sel(beats[st>np.percentile(st,70)]),'drops_s':sorted(jumps),'seconds':sec},ensure_ascii=False))
