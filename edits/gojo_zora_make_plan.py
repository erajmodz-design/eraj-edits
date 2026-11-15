import os
import json, math
G='/home/user/montage/src/gojo.mp4'; TJ='/home/user/montage/src/toji.mp4'
SB=json.load(open('storyboard.json')); END=40.9; T=0.5803; b=lambda n:round(5.486+n*T,3)
TR={'—':'cut','рывок':'whip','зум насквозь':'zoom','вспышка+тряска':'flash','глитч':'glitch','сдвиг двух кадров':'push',
    'рывок по скорости':'whip','зум-удар':'punch','вспышка':'flash','RGB-сдвиг':'rgb','RGB-глитч':'glitch','поворот':'spin','направленный блюр':'vwhip',
    'маска-переход':'mask','зум':'punch','влёт в зрачок':'punch','замедление':'cut','зум с поворотом→белое':'zoom','удар дропа':'flash',
    'сдвиг':'push','зум-отъезд':'zoom','реверс':'whip','медленный зум 1.30':'punch','затемнение':'cut'}
HAIR={1,2,7,12,14,17,25,28,29,30}
ACTION={6,7,8,9,12,13,14,21,22,23,24}
ENERGY={6,9,19,21,23}
shots=[]; jobs=[]
for i,s in enumerate(SB):
    n=i+1; a=s['at']; e=SB[i+1]['at'] if i+1<len(SB) else END; d=e-a
    sh=dict(at=a,end=e,name=s['name'],tin=TR[s['tr']],dir=1 if n%2 else -1,eye=s['eye'],hair=n in HAIR,energy=n in ENERGY,x=s['x'])
    if n in ACTION: sh['remap']=[1.6,0.45,1.0]; need=d*1.05*1.0
    else: sh['speed']=0.45 if s['eye'] else 0.55; need=d*sh['speed']
    # camera: vary direction/intensity, target zoom 1.30
    cams=[dict(z=[1.0,1.30]),dict(z=[1.30,1.05],ease='out'),dict(z=[1.0,1.18],rot=[-3,3]),dict(z=[1.05,1.25],pan=[-40,40]),dict(z=[1.12,1.30],rot=[2,-2])]
    sh.update(cams[i%5])
    if n==30: sh['pingpong']=0.9; sh.pop('speed',None); sh.pop('remap',None); need=0.9
    if n==18: sh.update(z=[1.0,2.6],ease='in')                        # fly into the pupil
    if n==20: sh.update(z=[1.0,2.4],rot=[0,-24],ease='io')
    if n==31: sh.update(z=[1.0,1.30],ease='io'); sh['speed']=0.3; need=d*0.3
    sp=min([sh.get('speed',1)]+sh.get('remap',[1]))
    clip=f'/home/user/montage/zora/clips/z{i:02d}.mp4'; sh['clip']=clip
    jobs.append(dict(i=i,file=G if s['f']=='G' else TJ,src=s['t']-0.05,span=round(need+0.35,3),x=s['x'],out=clip,
                     mult=2 if s['f']=='G' else (2 if sp>=.5 else 3)))
    shots.append(sh)
FX=[]
eyek=[[0,0],[3.26,0],[5.4,1.0],[40.9,1.0]]
hits=[b(0),17.09,24.29,27.92,23.3+0.95]
plan=dict(track='/home/user/montage/zora/zora.wav',total=END,fps=60,size=1080,shots=shots,hits=hits,
          flashes=[[b(0),'#ffffff',1.0],[10.71,'#bfefff',.7],[17.09,'#ffffff',.8],[24.29,'#ffffff',1.0],[31.40,'#ffffff',.7],[24.25,'#ffffff',1.0]],
          rgb=[b(0),11.29,17.09,24.29,27.92,30.24],eye_curve=eyek,beat=T,grid=[5.486,24.44])
# hand-marked irises and in-clip scene cuts (checked on gridded frames)
ann=json.load(open('eyes_ann.json')); cuts=json.load(open('cuts.json')) if os.path.exists('cuts.json') else {}
for n,sh in enumerate(plan['shots'],1):
    if str(n) in ann: sh['eyes_kf']=ann[str(n)]
    if str(n) in cuts: sh['cut']=cuts[str(n)][0]-3
json.dump(plan,open('plan.json','w'),indent=1); json.dump(jobs,open('jobs.json','w'),indent=1)
print(len(shots),'shots, source %.1f s'%sum(j['span'] for j in jobs))
