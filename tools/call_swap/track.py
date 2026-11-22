import cv2, numpy as np, json
det=json.load(open('circles.json'))
def crop(i,x,y,r,n=40):
    im=cv2.imread(f'fr/{i+1:04d}.png',0).astype(np.float32)
    k=0.8*r; M=np.float32([[n/(2*k),0,n/2-x*n/(2*k)],[0,n/(2*k),n/2-y*n/(2*k)]])
    c=cv2.warpAffine(im,M,(n,n),borderValue=0)
    c-=c.mean(); return c/(np.linalg.norm(c)+1e-6)
def find(i,xh):
    return min(det[str(i)],key=lambda d:abs(d[0]-xh))
T={'A':(30,540),'B':(96,540),'C':(126,300),'D':(156,540),'E':(312,540)}
tmpl={}
for k,(i,xh) in T.items():
    d=find(i,xh); tmpl[k]=crop(i,*d[:3]); print(k,i,d)
tracks={k:{} for k in T}
for i in range(323):
    for d in det[str(i)]:
        if d[2]<34: continue
        c=crop(i,*d[:3]); sc={k:float((c*t).sum()) for k,t in tmpl.items()}
        k=max(sc,key=sc.get)
        if sc[k]>0.45:
            if i in tracks[k] and tracks[k][i][3]>sc[k]: continue
            tracks[k][i]=d[:3]+[sc[k]]
for k in tracks: 
    fr=sorted(tracks[k]); print(k,len(fr),fr[:3],fr[-3:])
json.dump({k:{str(i):v for i,v in t.items()} for k,t in tracks.items()},open('tracks.json','w'))
