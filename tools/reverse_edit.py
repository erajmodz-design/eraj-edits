"""Beat-synced 'smooth reverse' edit (vertical 9:16 by default), the style of the reference reel DdIXiiTTvCh.
usage: python3 tools/reverse_edit.py plan.json
plan.json:
 {"out":"edit.mp4","music":"track.mp3","sources":{"n1":"/path/a.mp4"},
  "size":[1080,1920], "beats":[...music times...],   # first beat = music start, last = end
  "intro_beats":8,                                      # hard cuts until the phonk beat enters
  "intro_double_last":2,                                # last N intro beats split in halves (build-up)
  "intro":[["n1",95.4],...], "rev":[["n1",137.3],...]}   # [source, start second]
Reverse shot = 2 beats: forward (colour, punch zoom) / rewind (B&W, ghost trail, blur) / forward / rewind.
"""
import subprocess,json,sys,os
P=json.load(open(sys.argv[1])); W,H=P.get('size',[1080,1920])
SRC=P['sources']; beats=P['beats']; M0=beats[0]; F=lambda t: round(t*60)
GR="eq=contrast=1.12:saturation=1.1:gamma=1.3,colorbalance=bs=0.05:rh=0.03"; BW="hue=s=0,eq=contrast=1.3:gamma=1.3"
V=f"fps=60,setpts=PTS-STARTPTS,scale=-2:{H},crop={W}:{H}" if W<H else f"fps=60,setpts=PTS-STARTPTS,scale=-2:{H},crop={W}:{H}"
ZP=lambda z0,n: f"zoompan=z='{z0}-({z0}-1)*on/{n}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s={W}x{H}:fps=60"
ib=P.get('intro_beats',8); dl=P.get('intro_double_last',2); intro=P['intro']; rev=P['rev']
segs=[];k=0
for i in range(ib):
    a,b=beats[i],beats[i+1]
    if i>=ib-dl: m=(a+b)/2; segs+= [('cut',intro[k],a,m),('cut',intro[k+1],m,b)]; k+=2
    else: segs.append(('cut',intro[k],a,b)); k+=1
j=0
for i in range(ib,len(beats)-1,2): segs.append(('rev',rev[j%len(rev)],beats[i],beats[min(i+2,len(beats)-1)])); j+=1
os.makedirs('seg',exist_ok=True); lst=[]
for idx,(kind,(src,st),a,b) in enumerate(segs):
    n=F(b-M0)-F(a-M0); out=f'seg/r{idx:02d}.mp4'
    if kind=='cut':
        fc=f"[0:v]{V},{ZP(1.18,n)},{BW if idx%2==0 else GR},eq=brightness='if(lt(t,0.07),0.45*(1-t/0.07),0)':eval=frame"
    else:
        q=[F(a-M0)+round(n*p/4) for p in range(5)]; L=[q[p+1]-q[p] for p in range(4)]
        fc=(f"[0:v]{V},trim=end_frame={max(L)+2},setpts=PTS-STARTPTS,split=4[a][b][c][d];"
            f"[a]trim=end_frame={L[0]},setpts=PTS-STARTPTS,{ZP(1.16,L[0])},{GR}[a2];"
            f"[b]trim=end_frame={L[1]},reverse,setpts=PTS-STARTPTS,tmix=frames=6,gblur=sigma=3:sigmaV=0.5,{BW}[b2];"
            f"[c]trim=end_frame={L[2]},setpts=PTS-STARTPTS,{ZP(1.10,L[2])},{GR}[c2];"
            f"[d]trim=end_frame={L[3]},reverse,setpts=PTS-STARTPTS,tmix=frames=6,gblur=sigma=3:sigmaV=0.5,{BW}[d2];"
            f"[a2][b2][c2][d2]concat=n=4:v=1:a=0,gblur=sigma='24':enable='lt(t,0.06)',eq=brightness='if(lt(t,0.05),0.3,0)':eval=frame")
    r=subprocess.run(['ffmpeg','-v','error','-y','-ss',str(st),'-t','4','-i',SRC[src],'-filter_complex',fc+',format=yuv420p',
        '-frames:v',str(n),'-an','-c:v','libx264','-crf','16','-preset','fast',out],capture_output=True,text=True)
    if r.returncode: sys.exit(f'{out}: {r.stderr[-500:]}')
    lst.append(f"file '{out}'")
open('seg/list.txt','w').write('\n'.join(x.replace('seg/','') for x in lst))
dur=F(beats[-1]-M0)/60; font=P.get('font','')
brand=f",drawtext=fontfile={font}:text='ERAJ EDITZ':fontsize=34:fontcolor=0xff1f3d@0.85:x=(w-text_w)/2:y=h-140" if font else ""
subprocess.run(['ffmpeg','-v','error','-y','-f','concat','-safe','0','-i','seg/list.txt','-ss',str(M0),'-t',f'{dur:.3f}','-i',P['music'],
 '-filter_complex',f"[0:v]noise=alls=5:allf=t,vignette=PI/5,fade=out:st={dur-0.5:.3f}:d=0.5{brand},format=yuv420p[v];[1:a]afade=t=out:st={dur-0.7:.3f}:d=0.7,loudnorm=I=-15:TP=-1:LRA=11[a]",
 '-map','[v]','-map','[a]','-c:v','libx264','-crf','17','-r','60','-c:a','aac','-b:a','256k','-movflags','+faststart',P['out']],check=True)
print('ok',len(segs),'segments',round(dur,2),'s ->',P['out'])
