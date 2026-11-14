import json, glob
G='/home/user/montage/src/gojo.mp4'; TJ='/home/user/montage/src/toji.mp4'
T=0.5803; b=lambda n: round(5.486+n*T,4); g2=lambda n: round(24.44+n*T,4)
S=[]
def add(at,src,file=TJ,**o): S.append(dict(at=round(at,4),clip=file,src=src,**o))
# 1. intro: Gojo smashing (gojo.mp4 1:14), counter in the corner
add(0.0,77.5,G,tin='cut')
add(2.08,79.85,G,tin='whip',dir=1)
add(3.26,80.9,G,tin='zoom',speed=0.6)
# 2. MAXIMUM on the beat
add(b(0),308.0,tin='punch',glow=0.3,text={'s':'MAXIMUM','size':200,'y':0.5,'color':'#ff1f3d'})
# 3. red slow-down, ERAJ EDITZ on the floor, Toji stands in the temple
add(b(1),401.4,cx=0.5,speed=0.3,look='red',tin='flash',floor={'s':'ERAJ EDITZ'})
# 4. fight: Toji presses
F=[(3,317.2,2,dict(tin='punch')),(5,320.2,1,dict(tin='whip',dir=1)),(6,323.4,1,dict(tin='whip',dir=-1)),(7,326.2,2,dict(tin='zoom',ramp=[1.6,0.7])),
   (9,332.2,1,dict(tin='spin',dir=1)),(10,335.2,1,dict(tin='punch')),(11,341.3,1,dict(tin='cut')),(12,344.2,2,dict(tin='zoom',echo=True)),
   (14,347.3,1,dict(tin='whip',dir=1)),(15,356.2,2,dict(tin='punch')),(17,362.3,1,dict(tin='whip',dir=-1)),(18,365.2,1,dict(tin='cut')),
   (19,386.2,2,dict(tin='zoom')),(21,392.2,2,dict(tin='cut',look='bw')),(23,440.2,1,dict(tin='punch')),(24,449.2,2,dict(tin='punch',glow=0.3)),
   (26,459.0,1,dict(tin='zoom')),(27,479.3,2,dict(tin='spin',dir=-1,glow=0.4))]
for n,src,_,o in F: add(b(n),src,**o)
# 5. purple: hand -> beam -> Toji hit -> eye, camera flies into the pupil
add(b(29),687.0,tin='punch',glow=0.6)
add(b(30),693.2,tin='zoom',glow=0.5)
add(23.30,696.2,tin='whip',dir=1,glow=0.4)
add(23.66,711.3,cx=0.5,speed=0.5,tin='cut',eye={'cx':0.5,'cy':0.5,'r':0.075,'zoom':10})
# 6. beat back: arms spread, manga faces behind (0.1 s, zoom 1.30)
add(24.29,612.3,speed=0.5,tin='flash',mangabg=True,mask_every=4)
# 7. 5 reverses (ping-pong) with fan-animation hits between
R=[(4,(G,441.6,1.4)),(9,(G,570.95,1.4)),(14,(TJ,601.0,1.2)),(19,(G,147.4,1.4)),(24,(G,578.95,1.4))]
FAN=[(8,(G,587.95)),(13,(G,596.3)),(18,(G,139.7)),(23,(G,121.9))]
for n,(f,src,span) in R: add(g2(n),src,f,pingpong=span,tin=['zoom','spin','whip','punch','zoom'][R.index((n,(f,src,span)))],dir=1,glow=0.3)
for n,(f,src) in FAN: add(g2(n),src,f,tin='punch',glow=0.5)
S.sort(key=lambda s:s['at'])
kicks=[0.91,1.49,2.08,2.68,3.26]
plan=dict(src=G,track='/home/user/montage/gojo_toji/zora.wav',t0=0.0,t1=40.9,fps=60,w=1080,h=1080,beat=T,
  hits=[b(0),b(3),23.30,24.29],red=[b(0),23.30],soft=sorted(set([s['at'] for s in S])-{b(0),b(3),23.30,24.29})+kicks,
  counter=dict(t0=0,t1=b(0),keys=[[0,1],[0.91,12],[1.49,25],[2.08,38],[2.68,50],[3.26,63],[5.40,99]],curve=1.6),
  manga=sorted(glob.glob('/home/user/montage/gojo_toji/manga/*.jpg')),shots=S)
json.dump(plan,open('plan.json','w'),indent=1); print(len(S),'shots')
