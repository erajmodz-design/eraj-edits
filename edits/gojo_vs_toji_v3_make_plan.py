import json, math
TJ='/home/user/montage/src/toji.mp4'; T=0.5998; b=lambda n: round(12.348+n*T,3)
# at, src, speed, look, camera, name
S=[(0.0,670.0,0.4,'natural',dict(z=[1.0,1.12]),'капля'),
   (3.64,667.5,0.5,'natural',dict(z=[1.15,1.0],ease='out'),'глаз в золоте'),
   (5.14,458.8,0.5,'natural',dict(z=[1.0,1.1]),'смех Годжо'),
   (7.55,675.8,0.6,'natural',dict(z=[1.0,1.08]),'Тоджи с цепями'),
   (b(-6),680.6,0.6,'natural',dict(z=[1.0,1.1]),'сферы'),
   (b(-4),683.0,0.5,'natural',dict(z=[1.0,1.25]),'вихрь'),
   (b(-2),684.9,0.5,'natural',dict(z=[1.0,1.1]),'красное и синее'),
   (b(0),687.0,0.4,'natural',dict(z=[1.0,1.15]),'фиолетовый в руке'),
   (b(4),694.3,0.5,'natural',dict(z=[1.0,1.2]),'луч'),
   (b(6),695.5,0.5,'natural',dict(z=[1.0,1.1]),'Тоджи под лучом'),
   (b(9),697.8,0.4,'natural',dict(z=[1.0,1.12]),'лицо Тоджи'),
   (b(13),711.0,0.3,'blue',dict(z=[1.0,2.6],rot=[0,-25],ease='io'),'глаз Годжо'),
   (b(19),746.4,0.3,'natural',dict(z=[2.4,1.0],rot=[25,0],ease='out'),'глаз Тоджи'),
   (b(23),726.8,0.4,'natural',dict(z=[1.0,1.12]),'стена с дырой'),
   (b(27),730.6,0.4,'natural',dict(z=[1.0,1.1]),'кровь по дыре'),
   (b(30),739.0,0.3,'natural',dict(z=[1.0,1.08]),'рука бросает цепь'),
   (32.44,742.0,0.3,'natural',dict(z=[1.0,1.1]),'рана'),
   (34.84,744.6,0.4,'natural',dict(z=[1.0,1.12]),'рука в крови'),
   (37.24,735.5,0.3,'natural',dict(z=[1.0,1.15]),'Тоджи с дырой')]
END=b(47)
shots=[]; jobs=[]
for i,(a,src,sp,look,cam,name) in enumerate(S):
    e=S[i+1][0] if i+1<len(S) else END; clip=f'/home/user/montage/gt3/clips/g{i:02d}.mp4'
    shots.append(dict(at=a,end=e,clip=clip,speed=sp,look=look,name=name,**cam))
    jobs.append(dict(i=i,file=TJ,src=src,span=round((e-a)*sp+0.3,3),out=clip,mult=max(2,math.ceil(1/sp))))
FX=[dict(t0=3.6,t1=3.85,type='flash',color='#ffffff',peak=0.8),dict(t0=3.64,t1=3.9,type='zoomblur',k=1.0),
    dict(t0=5.05,t1=5.3,type='whip',dir=1),dict(t0=7.45,t1=7.7,type='dark'),dict(t0=7.55,t1=7.8,type='zoomblur',k=0.9),
    dict(t0=b(-6),t1=b(-6)+0.35,type='glitch'),dict(t0=b(-4),t1=b(-4)+0.25,type='zoomblur',k=1.1),dict(t0=b(-2)-0.12,t1=b(-2)+0.1,type='whip',dir=-1),
    dict(t0=b(0)-0.05,t1=b(0)+0.25,type='flash',color='#ffffff'),dict(t0=b(0),t1=b(0)+0.5,type='rays'),
    dict(t0=b(4)-0.25,t1=b(4)+0.05,type='flash',color='#ffffff'),dict(t0=b(4),t1=b(4)+0.3,type='zoomblur',k=1.2),
    dict(t0=b(6),t1=b(6)+0.3,type='glitch'),dict(t0=b(9),t1=b(9)+0.25,type='zoomblur',k=0.9),
    dict(t0=b(19)-0.3,t1=b(19)+0.05,type='flash',color='#ffffff'),dict(t0=b(23)-0.3,t1=b(23)+0.1,type='dark'),
    dict(t0=b(27)-0.12,t1=b(27)+0.1,type='whip',dir=1),dict(t0=b(30)-0.2,t1=b(30)+0.2,type='dark'),
    dict(t0=32.44,t1=32.7,type='flash',color='#ff2a3a',peak=0.6),dict(t0=34.84,t1=35.1,type='flash',color='#ffffff',peak=0.7),
    dict(t0=34.84,t1=35.1,type='zoomblur',k=1.0),dict(t0=37.24,t1=37.5,type='flash',color='#ff2a3a',peak=0.6),
    dict(t0=END-0.9,t1=END,type='dark')]
plan=dict(track='/home/user/montage/gt3/phonk2.wav',total=END,fps=60,size=1080,shots=shots,fx=FX,
          hits=[3.64,b(0),b(6),32.44,34.84,37.24],border=True)
json.dump(plan,open('plan.json','w'),indent=1); json.dump(jobs,open('jobs.json','w'),indent=1)
print(len(shots),'shots, total %.2f s, source %.1f s'%(END,sum(j['span'] for j in jobs)))
