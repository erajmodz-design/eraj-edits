import numpy as np, soundfile as sf, sys
sys.path.insert(0,'.')
from tl3 import *
exec(open("audio2.py").read().split("CL=clap()")[0].split("from tl import *")[1])
CL=clap(); PROG=[[57,60,64],[53,57,60],[48,52,55],[55,59,62]]; ROOT=[45,41,36,43]
MAIN=[(3.0,9.5),(11.5,14.8)]
for t0 in np.arange(0,15.0,2.0):
    if 9.5<=t0<11.0: continue
    ch=PROG[int(t0/2)%4]; put(mus,supersaw([note(m) for m in ch],2.05,900 if t0<3 else 1100),t0,0.33)
t=0.0
while t<14.8:
    inm=any(a<=t<b for a,b in MAIN); bi=int(round(t/B))%4; bar=int(t//2)%4
    if inm:
        if bi==0: put(mus,kick,t,1.3); put(mus,b808(note(ROOT[bar]-12),B*1.6),t,0.8)
        if bi==1: put(mus,kick,t+B/2,0.9)
        if bi==2: put(mus,CL,t,0.8)
        if bi==2 and bar%2: put(mus,b808(note(ROOT[bar]-5),B*0.9),t+B/2,0.6)
        steps=4 if (bi==3 and bar%2) else 2
        for k in range(steps): put(mus,hat(0.02 if steps==4 else 0.03),t+k*B/steps,0.15)
    elif 1.0<=t<3.0:
        put(mus,hat(0.02),t,0.06)
        if bi==0: put(mus,kick,t,0.5)
    t+=B
R=lambda n:load(f'rs/{n}.wav'); S=lambda n:load(f'sfx/{n}.wav')
def onset(y):
    a=np.abs(y).max(1); return np.argmax(a>0.3*a.max())/SR
def hit(buf,y,t,g): put(buf,y,t-onset(y),g)
KEYS=R('keys'); k1=KEYS[:int(0.09*SR)]
for tt,_ in PSS: hit(fx,k1,tt,1.0)
SPECIAL={'серия?':('bubbles',1.0),'РАНЬШЕ':('pop_hit',1.0),'Telegram':('ding',0.8),'месте':('pop_hit',0.9),'описании':('bubbles',0.9)}
click=R('clicks')[:int(0.1*SR)]
for g in GROUPS:
    for tt,w,pl in g[4]:
        if w in SPECIAL: n,gn=SPECIAL[w]; hit(fx,R(n),tt,gn)
        else: hit(fx,click,tt,0.8)
put(fx,R('rev_riser'),2.6-0.55,0.7)
put(fx,R('whoosh_in'),PHONE_IN-0.05,1.0)
for tt,_ in STOPS[1:]: put(fx,R('paper'),tt-0.05,0.7)
for (tt,_),n in zip(CHIPS,['woodpops','kick','woodpops','snares']): hit(fx,R(n),tt,0.7)
put(fx,R('riser2'),DIVE[1]-0.62,0.8); hit(fx,R('whoosh_click'),DIVE[1],1.0)
for tt,_ in FULL[1:]: hit(fx,R('whoosh_click') if tt==8.0 else click,tt,0.6)
# gag: ticking clock = hats, then strike + NO
hats=R('hats2')
for k in range(int((GAG[5]-GAG[0])/0.25)): put(fx,hat(0.015),GAG[0]+k*0.25,0.35)
hit(fx,click,9.5,0.8); hit(fx,click,9.75,0.8); hit(fx,click,10.0,0.8)
put(fx,R('paper'),GAG[4]-0.05,0.8)
hit(fx,R('boom'),GAG[5],1.0); hit(fx,R('pop_hit'),GAG[5],0.7)
put(fx,R('whoosh_in'),ARROW[0]-0.1,0.8)
for k in range(3): hit(fx,R('bubbles')[:int(0.12*SR)],ARROW[0]+0.15+k*0.35,0.6)
put(fx,R('rev_riser'),LOGO-0.55,0.8); hit(fx,R('ding'),LOGO+0.55,0.7); put(fx,S('shimmer_m0'),LOGO+0.8,0.3)
put(fx,S('pro_sub_drop_low'),14.8-0.05,0.4)
mix=mus*0.72+fx*1.0
mix*=np.clip((DUR-np.arange(N)/SR)/0.5,0,1)[:,None]
mix=np.tanh(mix*1.1)/1.1
sf.write('outro3_raw.wav',mix,SR)
