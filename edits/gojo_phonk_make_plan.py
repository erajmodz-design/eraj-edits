import json
T=0.343; A0=29.77; t0=A0-10*T; D0=40.138; GAP=59.724; FIN=61.35; t1=62.55
segs=[tuple(map(float,l.split())) for l in open('segs.txt')]
def seg(s):
    for a,b in segs:
        if abs(a-s)<0.02: return a,b
    raise SystemExit(f'no seg {s}')
ka=lambda k: round(A0+k*T-t0,4); nd=lambda n: round(D0+n*T-t0,4)
shots=[]; warn=[]
def add(at,s,**o):
    a,b=seg(s); o.setdefault('src',round(a+0.12,3)); shots.append(dict(at=at,seg=[a,b],**o))
# intro, black & white
add(ka(-10),176.41,look='bw',tin='cut',text={'s':'SATORU','size':205,'y':0.42,'behind':True,'color':'#ffffff'})
add(ka(-6),192.19,look='bw',tin='whip',dir=1)
add(ka(-4),194.26,look='bw',tin='punch')
add(ka(-2),7.51,look='bw',tin='zoom')
add(ka(-1),10.38,look='bw',tin='cut')
add(ka(-0.5),13.31,look='flick',tin='punch')
# first hit
add(ka(0),32.67,glow=0.6,tin='punch',ramp=[1.6,0.6])
add(ka(2),15.35,tin='whip',dir=-1)
add(ka(3),17.32,tin='spin',dir=1)
add(ka(4),215.12,tin='zoom',glow=0.5,ramp=[1.8,0.8])
add(ka(6),219.52,tin='whip',dir=1,glow=0.4)
# breakdown: smooth slow-mo + text behind the character
add(ka(8),136.97,clip='c1.mp4',src=0.0,speed=0.5,tin='zoom',glow=0.35)
add(ka(16),222.19,clip='c2.mp4',src=0.0,speed=0.36,tin='whip',dir=-1,glow=0.3,text={'s':'GOJO','size':400,'y':0.40,'behind':True,'color':'#ff1f3d'})
add(ka(24),578.88,tin='punch',glow=0.5)
add(ka(26),587.89,tin='zoom')
add(ka(27),573.87,tin='cut',look='flick')
add(ka(28),331.60,tin='punch')
add(ka(28.5),29.03,tin='cut',look='bw')
add(ka(29),104.94,tin='punch')
add(ka(29.5),114.31,tin='zoom',glow=0.6)
# drop
D=[(0,139.64,2,dict(tin='zoom',glow=0.4)),(2,147.35,2,dict(tin='whip',dir=1,glow=0.3)),(4,441.47,2,dict(tin='punch',ramp=[1.7,0.7])),
   (6,439.24,2,dict(tin='spin',dir=-1)),(8,422.32,1,dict(tin='whip',dir=1)),(9,416.02,1,dict(tin='whip',dir=-1)),
   (10,412.51,2,dict(tin='zoom')),(12,443.64,2,dict(tin='vwhip',dir=1)),(14,449.28,2,dict(tin='punch',echo=True)),
   (16,456.19,2,dict(tin='spin',dir=1)),(18,459.26,1,dict(tin='cut')),(19,474.14,1,dict(tin='whip',dir=-1)),
   (20,477.11,2,dict(tin='zoom',ramp=[1.8,0.7])),(22,570.90,2,dict(tin='punch',echo=True)),(24,246.91,2,dict(tin='spin',dir=-1)),
   (26,253.85,1,dict(tin='whip',dir=1)),(27,260.39,1,dict(tin='whip',dir=-1)),(28,265.23,2,dict(tin='punch',look='flick')),
   (30,250.48,2,dict(tin='zoom')),(32,77.44,2,dict(tin='whip',dir=1,glow=0.4)),(34,79.78,2,dict(tin='spin',dir=1)),
   (36,82.52,1,dict(tin='cut')),(37,86.15,1,dict(tin='punch',look='red')),(38,124.22,2,dict(tin='zoom')),
   (40,131.26,2,dict(tin='whip',dir=-1)),(42,134.60,2,dict(tin='punch',echo=True)),(44,44.14,2,dict(tin='spin',dir=-1)),
   (46,49.05,2,dict(tin='zoom',ramp=[1.6,0.7])),(48,62.83,2,dict(tin='whip',dir=1)),(50,67.13,2,dict(tin='punch')),
   (52,5.14,2,dict(tin='spin',dir=1,glow=0.4)),(54,27.39,2,dict(tin='zoom')),(56,59.23,2,dict(tin='whip',dir=-1))]
for n,s,b,o in D: add(nd(n),s,**o)
add(round(GAP-t0,4),504.47,look='bw',speed=0.7,tin='flash',text={'s':'THE\nSTRONGEST','size':170,'y':0.45,'behind':True,'color':'#ff1f3d'})
add(round(FIN-t0,4),596.23,tin='zoom',glow=0.7)
# source-length check
for i,s in enumerate(shots):
    end=shots[i+1]['at'] if i+1<len(shots) else t1-t0; dur=end-s['at']
    if 'clip' in s: continue
    if 'ramp' in s: need=dur*(s['ramp'][0]+s['ramp'][1])/2*1.05
    else: need=dur*s.get('speed',1.0)
    avail=s['seg'][1]-s['src']
    if need>avail: warn.append((s['seg'][0],round(need,2),round(avail,2)))
hits=[ka(0),nd(0),nd(20),round(FIN-t0,4)]
soft=sorted(set(round(s['at'],4) for s in shots)-set(hits))
plan=dict(src='/home/user/montage/src/gojo.mp4',track='/home/user/montage/gojo_phonk/track.mp3',t0=round(t0,3),t1=t1,fps=30,w=1080,h=1080,beat=T,
          hits=hits,red=[ka(0),nd(0),round(FIN-t0,4)],soft=soft,shots=[{k:v for k,v in s.items() if k!='seg'} for s in shots])
json.dump(plan,open('plan.json','w'),indent=1)
print(len(shots),'shots, total',round(t1-t0,2),'s; too short:',warn)
