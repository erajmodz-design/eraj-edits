import json, numpy as np
t=json.load(open('tracks.json'))
N=323
ORDER=['A','C','D','E','B']
# existence spans (join start, full, leave start, gone)
SPAN={'A':(-1,0,196,206),'B':(72,80,258,268),'C':(102,112,228,236),'D':(136,144,288,298),'E':(166,176,330,340)}
X={k:np.full((N,3),np.nan) for k in ORDER}
for k in ORDER:
    for i,d in t[k].items():
        i=int(i); s=SPAN[k]
        if s[0]<=i<s[3]: X[k][i]=d[:3]
    # robust: drop outliers vs rolling median
    a=X[k]
    for _ in range(2):
        b=a.copy()
        for i in range(N):
            w=a[max(0,i-4):i+5]; w=w[~np.isnan(w[:,0])]
            if len(w)>=3 and not np.isnan(a[i,0]):
                m=np.median(w,0)
                if abs(a[i,0]-m[0])>0.22*m[2] or abs(a[i,2]-m[2])>0.15*m[2] or abs(a[i,1]-m[1])>0.2*m[2]: b[i]=np.nan
        a=b
    X[k]=a
def interp(a,maxgap=14):
    a=a.copy(); idx=np.where(~np.isnan(a[:,0]))[0]
    for p,q in zip(idx,idx[1:]):
        if 1<q-p<=maxgap:
            for i in range(p+1,q): u=(i-p)/(q-p); a[i]=a[p]*(1-u)+a[q]*u
    return a
for k in ORDER: X[k]=interp(X[k])
ORIG={k:X[k].copy() for k in ORDER}
# pair offsets (dx/r, dy/r) between neighbours, as function of time
def present(k,i): s=SPAN[k]; return s[0]<=i<s[3]
for it in range(6):
    for i in range(N):
        for j,k in enumerate(ORDER):
            if not present(k,i) or not np.isnan(X[k][i,0]): continue
            # find a neighbour with value (nearest in order, among present)
            for step in (-1,1):
                m=j+step
                while 0<=m<len(ORDER) and not present(ORDER[m],i): m+=step
                if not (0<=m<len(ORDER)) or np.isnan(X[ORDER[m]][i,0]): continue
                nb=X[ORDER[m]][i]
                # nearest frame where both known -> relative offset
                best=None
                for dt in range(1,200):
                    for ii in (i-dt,i+dt):
                        if 0<=ii<N and not np.isnan(X[k][ii,0]) and not np.isnan(X[ORDER[m]][ii,0]): best=ii;break
                    if best is not None: break
                if best is not None:
                    o=X[ORDER[m]][best]; me=X[k][best]
                    rel=(me-o)/o[2]
                    X[k][i]=[nb[0]+rel[0]*nb[2], nb[1]+rel[1]*nb[2], nb[2]*me[2]/o[2]]
                else:
                    X[k][i]=[nb[0]-step*2.6*nb[2], nb[1], nb[2]]
                break
        # after each pass also interpolate
    for k in ORDER: X[k]=interp(X[k],40)
# join / leave ramps and fade-in extrapolation
for k in ORDER:
    idx=np.where(~np.isnan(ORIG[k][:,0]))[0]; f,l=idx[0],idx[-1]; s0,_,_,s3=SPAN[k]
    for i in range(max(0,s0),f):
        if k=='A':
            sl=(ORIG[k][f+5]-ORIG[k][f])/5; X[k][i]=ORIG[k][f]+sl*(i-f); X[k][i,2]=min(X[k][i,2],285)
        else: X[k][i,2]=ORIG[k][f,2]*(i-s0+1)/(f-s0+1)
    for i in range(l+1,min(N,s3)):
        X[k][i,2]=ORIG[k][l,2]*(s3-i)/(s3-l)
# scale join/leave
out={}
for i in range(N):
    out[i]=[]
    for k in ORDER:
        if not present(k,i) or np.isnan(X[k][i,0]): continue
        s=SPAN[k]; x,y,r=X[k][i]
        out[i].append([k,float(x),float(y),float(r)])
json.dump(out,open('final.json','w'))
for k in ORDER: print(k,int(np.isnan(X[k][:,0]).sum()))
# --- manual fixes ---
out=json.load(open('final.json'))
def get(i,k):
    for d in out[str(i)]:
        if d[0]==k: return d
for i in range(196,234):
    e=get(i,'E'); d=get(i,'D')
    if e and d:
        w=min(1,(i-196)/4,(233-i)/4)
        nx,ny,nr=d[1]+2.6*d[3],d[2]-0.15*d[3],d[3]*1.05
        e[1]=e[1]*(1-w)+nx*w; e[2]=e[2]*(1-w)+ny*w; e[3]=e[3]*(1-w)+nr*w
# end frames: smooth E
ends={316:(537,551,223),317:(537,551,219),318:(540,551,208),319:(544,551,197),320:(546,551,184),321:(548,551,171),322:(550,551,158)}
for i,(x,y,r) in ends.items():
    out[str(i)]=[d for d in out[str(i)] if d[0]!='E']+[['E',x,y,r]]
json.dump(out,open('final.json','w'))
