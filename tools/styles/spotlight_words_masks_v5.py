import numpy as np, os, sys
sys.path.insert(0,'.'); import seg
from masks3 import frames
J={'hero':('g',159.03,48),'c1':('g',151.37,48),'c2':('g',578.87,48),'c3':('t',612.0,48),'c4':('g',263.2,48),'c5':('g',592.3,48),'c6':('g',549.83,48)}
for k,(s,t,n) in J.items():
    f=f'cache/{k}.npz'
    if os.path.exists(f): continue
    fr=frames(s,t,n); m=np.stack([(seg.mask(x)*255).astype(np.uint8) for x in fr]); np.savez(f,f=fr,m=m); print(f,flush=True)
