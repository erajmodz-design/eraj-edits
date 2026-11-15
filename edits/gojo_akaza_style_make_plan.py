import json
G='/home/user/montage/src/gojo.mp4'; TJ='/home/user/montage/src/toji.mp4'
S=[  # at,end,file,src,speed,look,camera
 (0.0,0.283,G,33.2,0.6,'blue',dict(z=[1.08,1.15])),
 (0.283,0.917,G,7.8,0.6,'blue',dict(z=[1.0,1.12])),
 (0.917,1.083,G,190.0,0.6,'dark',dict(z=[1.05,1.1])),
 (1.083,1.917,G,122.4,0.6,'blue',dict(z=[1.0,1.1])),
 (1.917,2.25,G,579.5,0.5,'dark',dict(z=[1.1,1.0])),
 (2.25,5.5,G,79.9,'remap','blue',dict(z=[1.0,1.12],remap=[0.9,0.8,0.6,0.5,0.35])),
 (5.5,8.083,G,222.25,0.35,'blue',dict(z=[1.0,1.18])),
 (8.083,8.70,G,81.6,0.8,'blue',dict(z=[1.0,3.2],ease='in')),
 (8.70,9.533,G,441.8,0.6,'blue',dict(z=[1.0,1.06])),
 (9.533,10.25,G,442.6,0.5,'blue',dict(z=[1.15,1.3])),
 (10.25,10.5,G,443.0,0.5,'dark',dict(z=[1.3,1.35])),
 (10.5,11.33,G,439.4,0.7,'blue',dict(z=[1.0,1.1])),
 (11.33,12.25,G,137.3,0.5,'blue',dict(z=[1.0,1.12])),
 (12.25,13.3,G,33.6,0.5,'blue',dict(z=[1.0,2.4],rot=[0,-28],ease='io')),
 (13.3,14.25,G,15.6,0.6,'orange',dict(z=[1.0,1.1])),
 (14.25,15.2,TJ,645.5,0.6,'orange',dict(z=[1.0,1.1])),
 (15.2,16.133,G,159.5,0.6,'blue',dict(z=[1.0,1.1])),
 (16.133,17.1,G,554.5,0.6,'orange',dict(z=[1.0,1.1])),
 (17.1,18.1,G,441.8,0.6,'blue',dict(z=[1.05,1.15])),
 (18.1,18.8,G,439.4,0.7,'blue',dict(z=[1.0,1.08])),
 (18.8,19.6,G,137.3,0.5,'blue',dict(z=[1.0,1.1])),
 (19.6,20.88,G,33.6,0.5,'blue',dict(z=[1.0,2.4],rot=[0,-28],ease='io')),
 (20.88,21.817,G,15.6,0.6,'orange',dict(z=[1.0,1.1])),
 (21.817,22.75,TJ,645.5,0.6,'orange',dict(z=[1.0,1.1])),
 (22.75,23.7,G,159.5,0.6,'blue',dict(z=[1.0,1.1])),
 (23.7,24.667,G,554.5,0.6,'orange',dict(z=[1.15,1.0],ease='out')),
]
shots=[]; jobs=[]
for i,(a,b,f,src,sp,look,cam) in enumerate(S):
    dur=b-a; s=dict(at=a,end=b,look=look,**cam)
    if sp=='remap': need=dur*sum(cam['remap'])/len(cam['remap'])*1.05
    else: s['speed']=sp; need=dur*sp
    clip=f'/home/user/montage/ref3/clips/r{i:02d}.mp4'; s['clip']=clip
    jobs.append(dict(i=i,file=f,src=src,span=round(need+0.25,3),out=clip,mult=3 if (sp=='remap' or sp<0.55) else 2))
    shots.append(s)
FX=[dict(t0=1.55,t1=1.917,type='glowup',color='#b04cff'),dict(t0=1.917,t1=2.25,type='orb',color='#7fd4ff'),
    dict(t0=5.45,t1=5.6,type='flash',color='#ff2a3a'),dict(t0=5.55,t1=5.95,type='flash',color='#ffffff'),
    dict(t0=8.083,t1=8.70,type='zoomblur',k=1.2),dict(t0=8.62,t1=8.80,type='flash',color='#bfefff',peak=0.6),
    dict(t0=8.88,t1=9.35,type='glitch'),dict(t0=9.45,t1=9.62,type='whip',dir=1),dict(t0=9.60,t1=9.85,type='rays'),
    dict(t0=10.25,t1=10.5,type='dark'),dict(t0=10.5,t1=10.7,type='zoomblur',k=1.0,out=True),
    dict(t0=11.25,t1=11.45,type='zoomblur',k=1.0),dict(t0=13.0,t1=13.3,type='flash',color='#ffffff'),dict(t0=13.0,t1=13.45,type='zoomblur',k=1.3),
    dict(t0=14.2,t1=14.32,type='flash',color='#ffd2a0',peak=0.5),dict(t0=15.15,t1=15.27,type='zoomblur',k=0.8),
    dict(t0=16.08,t1=16.2,type='flash',color='#ffffff',peak=0.5),dict(t0=16.95,t1=17.2,type='whip',dir=-1),
    dict(t0=17.75,t1=18.15,type='dark'),dict(t0=18.1,t1=18.3,type='zoomblur',k=1.0,out=True),dict(t0=18.72,t1=18.88,type='zoomblur',k=0.9),
    dict(t0=20.5,t1=20.88,type='flash',color='#ffffff'),dict(t0=20.6,t1=21.0,type='zoomblur',k=1.3),
    dict(t0=21.77,t1=21.87,type='flash',color='#ffd2a0',peak=0.5),dict(t0=22.7,t1=22.82,type='zoomblur',k=0.8),
    dict(t0=23.65,t1=23.77,type='flash',color='#ffffff',peak=0.5),dict(t0=24.2,t1=24.667,type='zoomblur',k=1.0,out=True),
    dict(t0=24.4,t1=24.667,type='dark')]
plan=dict(track='/home/user/montage/ref3/ref.mp4',total=26.383,fps=60,size=1080,shots=shots,fx=FX,
  counter=dict(t0=2.25,t1=5.55,keys=[[2.25,1],[2.39,8],[2.88,22],[3.37,37],[3.83,52],[4.32,66],[4.76,80],[5.25,93],[5.45,100]]),
  hits=[5.5,8.70,9.533,13.3,20.88],border=True)
json.dump(plan,open('plan.json','w'),indent=1); json.dump(jobs,open('jobs.json','w'),indent=1)
print(len(shots),'shots, source', round(sum(j['span'] for j in jobs),1),'s')
