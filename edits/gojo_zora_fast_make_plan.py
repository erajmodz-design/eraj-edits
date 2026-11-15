"""Gojo x MONTAGEM ZORA, fast version: 55 shots, a cut on every beat. Reuses the clips of the first version."""
import os, json
G='/home/user/montage/src/gojo.mp4'; TJ='/home/user/montage/src/toji.mp4'; OLD='/home/user/montage/zora'
SB=json.load(open('storyboard.json')); END=40.9; T=0.5803; b=lambda n:round(5.486+n*T,3)
TR={'—':'cut','рывок':'whip','зум насквозь':'zoom','вспышка+тряска':'flash','глитч':'glitch','сдвиг двух кадров':'push',
    'рывок по скорости':'whip','зум-удар':'punch','вспышка':'flash','RGB-сдвиг':'rgb','RGB-глитч':'glitch','поворот':'spin','направленный блюр':'vwhip',
    'маска-переход':'mask','зум':'punch','влёт в зрачок':'punch','замедление':'cut','зум с поворотом→белое':'zoom','удар дропа':'flash',
    'сдвиг':'push','зум-отъезд':'zoom','реверс':'whip','медленный зум 1.30':'punch','затемнение':'cut'}
OHAIR={1,2,7,12,14,17,25,28,29,30}; OACT={6,7,8,9,12,13,14,21,22,23,24}; OEN={6,9,19,21,23}
oann=json.load(open(f'{OLD}/eyes_ann.json')); ocut=json.load(open(f'{OLD}/cuts.json'))
nann=json.load(open('eyes_ann.json')) if os.path.exists('eyes_ann.json') else {}
ncut=json.load(open('cuts.json')) if os.path.exists('cuts.json') else {}
cams=[dict(z=[1.0,1.30]),dict(z=[1.30,1.05],ease='out'),dict(z=[1.0,1.18],rot=[-3,3]),dict(z=[1.05,1.25],pan=[-40,40]),dict(z=[1.12,1.30],rot=[2,-2]),dict(z=[1.25,1.0],rot=[-4,0],ease='out')]
shots=[]; jobs=[]
for i,s in enumerate(SB):
    n=i+1; a=s['at']; e=SB[i+1]['at'] if i+1<len(SB) else END; d=e-a; o=s.get('old')
    hair=o in OHAIR if o else s['hair']; act=o in OACT if o else s['action']; en=o in OEN if o else s['action']
    sh=dict(at=a,end=e,name=s['name'],tin=TR[s['tr']],dir=1 if n%2 else -1,eye=s['eye'],hair=hair,energy=en,x=s['x'])
    if act: sh['remap']=[1.6,0.45,1.0]; need=d*1.05
    else: sh['speed']=0.45 if s['eye'] else 0.55; need=d*sh['speed']
    sh.update(cams[i%len(cams)])
    if o==30: sh['pingpong']=0.9; sh.pop('speed',None); sh.pop('remap',None); need=0.9
    if o==18: sh.update(z=[1.0,2.6],ease='in')
    if o==20: sh.update(z=[1.0,2.4],rot=[0,-24],ease='io')
    if o==31: sh.update(z=[1.0,1.30],ease='io'); sh['speed']=0.3; need=d*0.3
    if o:
        sh['clip']=f'{OLD}/clips/z{o-1:02d}.mp4'
        if str(o) in oann: sh['eyes_kf']=oann[str(o)]
        if str(o) in ocut: sh['cut']=ocut[str(o)][0]-3
    else:
        k=s['new']; sh['clip']=f'/home/user/montage/zora2/clips/n_{k}.mp4'
        if k in nann: sh['eyes_kf']=nann[k]
        if k in ncut: sh['cut']=ncut[k]
        jobs.append(dict(i=k,file=G if s['f']=='G' else TJ,src=s['t']-0.05,span=round(need+0.35,3),x=s['x'],out=sh['clip'],mult=2))
    shots.append(sh)
hits=[b(0),17.09,24.29,25.02,27.34,27.92,29.08]
plan=dict(track='/home/user/montage/zora2/zora.wav',total=END,fps=60,size=1080,shots=shots,hits=hits,
          flashes=[[b(0),'#ffffff',1.0],[10.13,'#bfefff',.7],[17.09,'#ffffff',.8],[24.25,'#ffffff',1.0],[25.02,'#ff4040',.6],[27.34,'#e0b0ff',.8],[31.40,'#ffffff',.7]],
          rgb=[b(0),10.71,13.03,17.09,24.29,26.18,27.92,29.08,30.24],eye_curve=[[0,0],[3.26,0],[5.4,1.0],[40.9,1.0]],beat=T,grid=[5.486,24.44])
json.dump(plan,open('plan.json','w'),indent=1); json.dump(jobs,open('jobs.json','w'),indent=1)
print(len(shots),'shots,',len(jobs),'new clips, source %.1f s'%sum(j['span'] for j in jobs))
