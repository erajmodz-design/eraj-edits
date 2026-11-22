import numpy as np, soundfile as sf, sys
sys.path.insert(0,'.')
from tl import *
from scipy.signal import butter, sosfilt
SR=44100; N=int(SR*DUR); B=0.5
rng=np.random.default_rng(3)
mus=np.zeros((N,2)); fx=np.zeros((N,2))
def load(p):
    y,sr=sf.read(p,always_2d=True)
    if sr!=SR:
        import librosa; y=np.stack([librosa.resample(y[:,c],orig_sr=sr,target_sr=SR) for c in range(y.shape[1])],1)
    if y.shape[1]==1: y=np.repeat(y,2,1)
    return y
def put(buf,y,t,g=1.0):
    i=int(t*SR); 
    if i<0: y=y[-i:]; i=0
    n=min(len(y),N-i)
    if n>0: buf[i:i+n]+=y[:n]*g
def lp(x,f,o=2): return sosfilt(butter(o,f,'low',fs=SR,output='sos'),x,axis=0)
def hp(x,f,o=2): return sosfilt(butter(o,f,'high',fs=SR,output='sos'),x,axis=0)
def env(n,a,d): t=np.arange(n)/SR; return np.minimum(1,t/max(a,1e-4))*np.exp(-t/d)
note=lambda m:440*2**((m-69)/12)
kick=load('sfx/cut_hit_kick.wav')
def clap():
    n=int(0.25*SR); x=rng.standard_normal(n); e=np.zeros(n)
    for o in (0,0.009,0.018): e+=np.roll(env(n,0.001,0.012),int(o*SR))
    e+=env(n,0.001,0.09)*0.6; y=hp(lp(x*e,6000),900)+np.sin(2*np.pi*190*np.arange(n)/SR)*env(n,0.001,0.04)*0.5
    y/=np.abs(y).max(); return np.stack([y,y],1)
def hat(d=0.03):
    n=int(0.12*SR); x=hp(rng.standard_normal(n),7000,4)*env(n,0.0005,d); x/=np.abs(x).max(); return np.stack([x*0.9,x],1)
def b808(f,dur):
    n=int(dur*SR); t=np.arange(n)/SR; fr=f*(1+1.5*np.exp(-t/0.03)); ph=2*np.pi*np.cumsum(fr)/SR
    y=np.tanh(2.2*np.sin(ph))*np.minimum(1,t/0.003)*np.exp(-t/max(0.25,dur*0.6))*np.clip((dur-t)/0.02,0,1); return np.stack([y,y],1)
def supersaw(freqs,dur,cut=1100):
    n=int(dur*SR); t=np.arange(n)/SR; out=np.zeros((n,2))
    for f in freqs:
        for k,dt in enumerate(np.linspace(-0.12,0.12,7)):
            s=2*((t*f*2**(dt/12)+rng.random())%1)-1; pan=k/6; out[:,0]+=s*(1-pan); out[:,1]+=s*pan
    out*=(np.minimum(1,t/0.25)*np.clip((dur-t)/0.3,0,1))[:,None]; return lp(out,cut)/(len(freqs)*5)
CL=clap()
PROG=[[57,60,64],[53,57,60],[48,52,55],[55,59,62]]; ROOT=[45,41,36,43]
MAIN=[(3.0,7.4),(9.3,12.8)]
# pads
for t0 in np.arange(0,13.0,2.0):
    if 7.4<=t0<9.0: continue
    ch=PROG[int(t0/2)%4]; put(mus,supersaw([note(m) for m in ch],2.05,900 if t0<3 else 1100),t0,0.35 if t0<3 else 0.3)
t=0.0
while t<12.8:
    inm=any(a<=t<b for a,b in MAIN)
    bi=int(round(t/B))%4; bar=int(t//2)%4
    if inm:
        if bi==0: put(mus,kick,t,1.3); put(mus,b808(note(ROOT[bar]-12),B*1.6),t,0.8)
        if bi==1: put(mus,kick,t+B/2,0.9)
        if bi==2: put(mus,CL,t,0.8)
        if bi==2 and bar%2: put(mus,b808(note(ROOT[bar]-5),B*0.9),t+B/2,0.6)
        steps=4 if (bi==3 and bar%2) else 2
        for k in range(steps): put(mus,hat(0.02 if steps==4 else 0.03),t+k*B/steps,0.17)
    elif t<3.0 and t>=1.0:
        put(mus,hat(0.02),t,0.06); 
        if bi==0: put(mus,kick,t,0.5)
    t+=B
S=lambda n:load(f'sfx/{n}.wav')
# Псс typing
for tt,_ in PSS: put(fx,S('pro_typing_key_soft'),tt-0.011,0.9)
SPECIAL={'серия?':('drip_bloop',0.03,0.9),'РАНЬШЕ':('impact_punch',0.066,0.9),'Telegram':('pro_notify_ding_2045',0.005,0.8),
         'месте':('pro_pop_in_round',0.019,0.8),'описании':('drip_bloop',0.03,0.9)}
for g in GROUPS:
    for tt,w,pl in g[4]:
        if w in SPECIAL: n,pk,gn=SPECIAL[w]; put(fx,S(n),tt-pk,gn)
        else: put(fx,S('pro_typing_key_blip'),tt-0.007,0.7)
put(fx,S('riser_snatch'),2.6-0.386,0.5)
put(fx,S('whoosh_big_swell'),PHONE_IN-0.2,0.6)
for (tt,_,_,_),n in zip(CHIPS,['ui_pop_blip','pro_pop_chirp','mallet_pluck','fit_pop_lip_pop']): put(fx,S(n),tt,0.8)
put(fx,S('whoosh_fast_whip'),PHONE_OUT-0.116,0.6)
# gag: wait a week? NO.
put(fx,S('pro_typing_key_blip'),WAIT[0]-0.007,0.7); put(fx,S('knock_double'),WAIT[2]-0.058,0.7)
put(fx,S('pro_zip_down'),WAIT[4]-0.059,0.7)
put(fx,S('glitch_hit'),WAIT[5]-0.252,0.6); put(fx,S('impact_deep'),WAIT[5]-0.084,0.9)
# arrow bounces
put(fx,S('pro_zip_up'),ARROW[0]-0.169,0.6)
for k in range(3): put(fx,S('drip_drop' if False else 'drip_bloop'),ARROW[0]+0.15+k*0.35,0.45)
put(fx,S('logo_sting_reverse_bloom'),LOGO-0.376,0.8); put(fx,S('shimmer_m0'),LOGO+0.6,0.35)
put(fx,S('pro_sub_drop_low'),12.8-0.05,0.4)
mix=mus*0.75+fx*1.0
mix*=np.clip((DUR-np.arange(N)/SR)/0.5,0,1)[:,None]
mix=np.tanh(mix*1.1)/1.1
sf.write('outro_raw.wav',mix,SR)
