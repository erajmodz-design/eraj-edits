import json, glob, sys, numpy as np
G='/home/user/montage/src/gojo.mp4'; TJ='/home/user/montage/src/toji.mp4'
T=0.5803; b=lambda n: round(5.486+n*T,4); g2=lambda n: round(24.44+n*T,4)
S=[]
def add(at,f,src,**o): S.append(dict(at=round(at,4),file=f,src=src,**o))
add(0.0,G,77.5,tin='cut',speed=1.3)
add(1.49,G,79.85,tin='push',dir=1,remap=[0.75,0.7,0.6,0.5,0.25],text={'s':'MAXIMUM','size':210,'y':0.5,'color':'#ff1f3d','glow':'#ffffff','from':round(b(0)-1.49,4)})
add(b(1),TJ,401.4,cx=0.5,speed=0.3,look='red',tin='flash',floor={'s':'ERAJ EDITZ'})
F=[(3,317.2,dict(tin='punch',remap=[1.4,0.4])),(5,323.4,dict(tin='push',dir=1,remap=[1.5,0.5])),(7,332.2,dict(tin='zoom',remap=[1.6,0.4,1.0],comp=True)),
   (9,341.3,dict(tin='spin',dir=1,remap=[1.2,0.5])),(11,344.2,dict(tin='push',dir=-1,remap=[1.0,0.4],comp=True,rim='#ffd0d0')),
   (13,356.2,dict(tin='zoom',remap=[1.5,0.4])),(15,365.2,dict(tin='push',dir=1,remap=[1.0,0.5])),(17,389.5,dict(tin='zoom',remap=[1.2,0.5])),
   (19,392.2,dict(tin='cut',look='bw',speed=0.5)),(21,440.2,dict(tin='punch',remap=[1.2,0.5])),(23,449.2,dict(tin='push',dir=-1,remap=[1.0,0.5],comp=True,rim='#ffe2a8')),
   (25,459.0,dict(tin='zoom',remap=[1.2,0.5],glow=0.3)),(27,479.3,dict(tin='spin',dir=-1,remap=[1.0,0.4],comp=True,rim='#ffe2a8',glow=0.4))]
for n,src,o in F: add(b(n),TJ,src,**o)
add(b(29),TJ,687.0,tin='punch',speed=0.5,glow=0.6)
add(b(30),TJ,693.2,tin='zoom',speed=0.6,glow=0.5)
add(23.30,TJ,696.2,tin='push',dir=1,speed=0.6,glow=0.4)
add(23.66,TJ,711.3,cx=0.5,speed=0.5,tin='cut',eye={'cx':0.5,'cy':0.5,'r':0.075,'zoom':10})
add(24.29,TJ,612.3,speed=0.5,tin='flash',mangabg=True,mask_every=6)
R=[(4,G,441.6,1.3,'zoom'),(9,G,570.95,1.1,'push'),(14,TJ,601.0,0.9,'spin'),(19,G,147.4,1.2,'push'),(24,G,578.95,1.2,'zoom')]
for k,(n,f,src,span,tin) in enumerate(R): add(g2(n),f,src,pingpong=span,tin=tin,dir=1 if k%2==0 else -1,glow=0.3)
S.sort(key=lambda s:s['at'])
for i,s in enumerate(S): s['dur']=(S[i+1]['at'] if i+1<len(S) else 40.9)-s['at']
# source seconds each shot needs (same speed curve as pro_edit.py)
def need(s):
    if 'pingpong' in s: return s['pingpong']
    u=s['dur']+0.3
    if 'remap' in s:
        k=s['remap']; xs=np.linspace(0,u,49)
        def sp(t):
            x=min(max(t/s['dur'],0),1)*(len(k)-1); i=min(int(x),len(k)-2); f=x-i; f=f*f*(3-2*f); return k[i]+(k[i+1]-k[i])*f
        return float(np.trapezoid([sp(t) for t in xs],xs))
    return u*s.get('speed',1.0)
jobs=[]
for i,s in enumerate(S):
    span=need(s)+0.15; clip=f'/home/user/montage/gojo_toji2/clips/c{i:02d}.mp4'
    jobs.append(dict(i=i,file=s.pop('file'),src=s['src'],span=round(span,3),cx=s.pop('cx',None),mult=3,out=clip))
    s['clip']=clip; s['src']=0.0; s.pop('dur')
json.dump(jobs,open('jobs.json','w'),indent=1)
plan=dict(track='/home/user/montage/gojo_toji2/zora.wav',t0=0.0,t1=40.9,fps=60,w=1080,h=1080,beat=T,
  hits=[b(0),b(3),b(13),23.30,24.29],red=[b(0),23.30],soft=[0.91,1.49,2.08,2.68,3.26]+[b(n) for n,_,_ in F if n not in (3,13)],
  counter=dict(t0=0,t1=b(0)+0.02,keys=[[0,1],[0.91,12],[1.49,25],[2.08,38],[2.68,50],[3.26,63],[5.40,99]]),
  fog=[[b(1),b(3),'#ff2a3a'],[b(3),b(29),'#a9bbe0']],grade=dict(contrast=0.2,vibrance=0.3),
  manga=sorted(glob.glob('/home/user/montage/gojo_toji/manga/*.jpg')),shots=S)
json.dump(plan,open('plan.json','w'),indent=1); print(len(S),'shots; source total %.1f s'%sum(j['span'] for j in jobs))
