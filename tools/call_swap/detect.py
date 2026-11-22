import cv2, numpy as np, json
ang=np.linspace(0,2*np.pi,120,endpoint=False); ca,sa=np.cos(ang),np.sin(ang)
G=np.array([(dx,dy,k) for dx in (-6,-3,0,3,6) for dy in (-6,-3,0,3,6) for k in np.linspace(0.9,1.1,9)])
def best(g,x,y,r):
    X=x+G[:,0]; Y=y+G[:,1]; Rr=r*G[:,2]
    def s(f):
        px=X[:,None]+Rr[:,None]*f*ca; py=Y[:,None]+Rr[:,None]*f*sa
        ok=(px>=0)&(px<g.shape[1])&(py>=0)&(py<g.shape[0])
        v=g[np.clip(py.astype(int),0,g.shape[0]-1),np.clip(px.astype(int),0,g.shape[1]-1)]
        return v,ok
    a,ok=s(0.985); b,_=s(1.10)
    d=np.where(ok,a-b,np.nan)
    cov=ok.mean(1)
    med=np.nanmedian(d,1); frac=np.nanmean(d>25,1)
    sc=np.where(cov>0.35,med*np.minimum(1,cov*1.5),-1)
    k=int(np.nanargmax(sc)); return sc[k],frac[k],X[k],Y[k],Rr[k]
res={}
for i in range(323):
    im=cv2.imread(f'fr/{i+1:04d}.png'); g=cv2.GaussianBlur(cv2.cvtColor(im,cv2.COLOR_BGR2GRAY),(5,5),1.5)
    gf=g.astype(np.float32)
    c=cv2.HoughCircles(g,cv2.HOUGH_GRADIENT,dp=1.5,minDist=40,param1=90,param2=28,minRadius=12,maxRadius=330)
    cand=[]
    if c is not None:
        for x,y,r in c[0][:60]:
            sc,fr,X,Y,R=best(gf,x,y,r)
            if sc>28 and fr>0.6: cand.append((sc,fr,X,Y,R))
    cand.sort(key=lambda c:-c[0]*c[4]**0.3)
    keep=[]
    for s,f,x,y,r in cand:
        if all(np.hypot(x-k[2],y-k[3])>0.8*(r+k[4]) for k in keep): keep.append((s,f,x,y,r))
    res[i]=[[float(x),float(y),float(r),round(float(s),1)] for s,f,x,y,r in keep]
json.dump(res,open('circles.json','w'))
