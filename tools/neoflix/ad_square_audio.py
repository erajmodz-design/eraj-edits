import numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt
SR=44100; DUR=14.0; N=int(SR*DUR); BPM=120; B=60/BPM
rng=np.random.default_rng(7)
mus=np.zeros((N,2)); sfxb=np.zeros((N,2)); vo=np.zeros((N,2))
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
def env(n,a,d):
    t=np.arange(n)/SR; return np.minimum(1,t/max(a,1e-4))*np.exp(-t/d)
note=lambda m:440*2**((m-69)/12)
# sections
MAIN=[(2.0,9.0),(10.5,13.5)]
def inmain(t): return any(a<=t<b for a,b in MAIN)
# drums
kick=load('sfx/cut_hit_kick.wav')
def clap():
    n=int(0.25*SR); x=rng.standard_normal(n); e=np.zeros(n)
    for o in (0,0.009,0.018): e+=np.roll(env(n,0.001,0.012),int(o*SR))
    e+=env(n,0.001,0.09)*0.6
    y=hp(lp(x*e,6000),900)
    body=np.sin(2*np.pi*190*np.arange(n)/SR)*env(n,0.001,0.04)*0.5
    y=y+body; y/=np.abs(y).max(); return np.stack([y,y],1)
def hat(d=0.03):
    n=int(0.12*SR); x=hp(rng.standard_normal(n),7000,4)*env(n,0.0005,d); x/=np.abs(x).max(); return np.stack([x*0.9,x],1)
CL=clap()
def b808(f,dur):
    n=int(dur*SR); t=np.arange(n)/SR
    fr=f*(1+1.5*np.exp(-t/0.03)); ph=2*np.pi*np.cumsum(fr)/SR
    y=np.tanh(2.2*np.sin(ph))*np.minimum(1,t/0.003)*np.exp(-t/max(0.25,dur*0.6))
    y*=np.clip((dur-t)/0.02,0,1); return np.stack([y,y],1)
# chord progression per bar (2 s): Am F C G
PROG=[[57,60,64],[53,57,60],[48,52,55],[55,59,62]]
ROOT=[45,41,36,43]
def supersaw(freqs,dur):
    n=int(dur*SR); t=np.arange(n)/SR; out=np.zeros((n,2))
    for f in freqs:
        for k,dt in enumerate(np.linspace(-0.12,0.12,7)):
            ff=f*2**(dt/12); ph=rng.random()
            s=2*((t*ff+ph)%1)-1
            pan=(k/6); out[:,0]+=s*(1-pan); out[:,1]+=s*pan
    a=np.minimum(1,t/0.25)*np.clip((dur-t)/0.3,0,1)
    out*=a[:,None]; return lp(out,1100)/ (len(freqs)*5)
def pluck(f,dur=0.22):
    n=int(dur*SR); t=np.arange(n)/SR
    s=(2*((t*f)%1)-1)*0.5+(2*((t*f*1.005+0.3)%1)-1)*0.5
    y=lp(s*env(n,0.002,0.06),1600); return np.stack([y*0.8,y],1)
for bar in range(7):
    t0=bar*2.0; ch=PROG[bar%4]
    if t0>=9.0 and t0<10.5: continue
    put(mus,supersaw([note(m) for m in ch]+[note(ch[0]+12)],2.05),t0,0.5 if t0<2 else 0.38)
# beat
t=2.0
while t<13.5-1e-6:
    if inmain(t):
        bi=int(round((t-2.0)/B))%4; bar=int(t//2)%4
        if bi in (0,): put(mus,kick,t,1.3)
        if bi==1: put(mus,kick,t+B/2,0.9)
        if bi==2: put(mus,CL,t,0.8)
        if bi==3 and rng.random()<0.5: put(mus,kick,t+B/2,0.7)
        # 808 on root
        if bi in (0,): put(mus,b808(note(ROOT[bar]-12),B*1.6),t,0.8)
        if bi==2 and bar%2==1: put(mus,b808(note(ROOT[bar]-5),B*0.9),t+B/2,0.6)
        # hats: 8ths with rolls
        steps=4 if (bi==3 and bar%2==1) else 2
        for k in range(steps): put(mus,hat(0.02 if steps==4 else 0.03),t+k*B/steps,0.18)
        # arp 16ths
        ch=PROG[bar]
        for k in range(4):
            m=ch[(bi*4+k)%3]+12+(12 if k==3 else 0); put(mus,pluck(note(m-12)),t+k*B/4,0.07)
    t+=B
# intro: soft hats ticking last 2 beats
for k in range(8): put(mus,hat(0.02),1.0+k*B/4,0.08+0.02*k)
# SFX
S=lambda n:load(f'sfx/{n}.wav')
put(sfxb,S('riser_build'),2.0-1.202,0.55)      # peak at drop
put(sfxb,S('impact_deep'),2.0-0.084,0.75)
put(sfxb,S('pro_sub_drop_low'),2.0-0.05,0.5)
# card whooshes every beat 2.0..6.5
for i in range(9): put(sfxb,S('whoosh_fast_tight'),2.0+i*B-0.162+0.25,0.22)
for i,tt in enumerate([3.75,4.05,4.35]): put(sfxb,S('pro_pop_in_round'),tt-0.019,0.45)  # voice chips
put(sfxb,S('pro_typing_run_tick'),5.05,0.25)    # counter
put(sfxb,S('whoosh_big_thump'),6.5-0.138,0.6)   # into wall
put(sfxb,S('pro_glitch_standard'),6.6,0.18)
put(sfxb,S('reverse_swell_cymbal'),9.0-0.518,0.5)
put(sfxb,S('impact_punch'),9.0-0.066,0.85)
put(sfxb,S('glitch_hit'),9.55-0.252,0.3)
put(sfxb,S('riser_rush'),10.5-1.746,0.35)
put(sfxb,S('logo_sting_reverse_bloom'),10.5-0.376,0.7)
put(sfxb,S('pro_impact_short'),10.5-0.181,0.6)
put(sfxb,S('pro_pop_in_deep'),12.0-0.019,0.5)    # button
put(sfxb,S('shimmer_m0'),12.6,0.35)
put(sfxb,S('pro_sub_drop_low'),13.5-0.05,0.45)
# voice
VT=[0.2,2.08,3.58,5.08,6.68,9.08,11.35]
for i,tt in enumerate(VT,1): put(vo,load(f'vo/T{i}.wav'),tt,1.0)
vo=hp(vo,90)
# sidechain duck music by voice envelope
ve=np.abs(vo[:,0]); k=int(0.03*SR); ve=np.convolve(ve,np.ones(k)/k,'same'); ve=ve/ (ve.max()+1e-9)
duck=1-0.45*np.clip(ve*4,0,1)
mix=mus*duck[:,None]*0.8+sfxb*0.9+vo*1.0
fade=np.clip((DUR-np.arange(N)/SR)/0.4,0,1); mix*=fade[:,None]
mix=np.tanh(mix*1.1)/1.1
sf.write('mix_raw.wav',mix,SR)
sf.write('stem_music.wav',mus*duck[:,None]*0.8,SR); sf.write('stem_vo.wav',vo,SR); sf.write('stem_sfx.wav',sfxb*0.9,SR)
