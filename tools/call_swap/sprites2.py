import numpy as np
from PIL import Image, ImageOps
from sprites import CROPS, U
D=560
def avatar(name, warm=0.0):
    f,(cx,cy,s)=CROPS[name]
    im=Image.open(U+f+'-image.jpg').convert('RGB').crop((cx-s//2,cy-s//2,cx+s//2,cy+s//2)).resize((D,D),Image.LANCZOS)
    g=ImageOps.autocontrast(ImageOps.grayscale(im),cutoff=1)
    a=np.asarray(g).astype(np.float32)/255
    a=np.clip(a**{'mahoraga':0.6,'sukuna':0.85,'itadori':0.72,'gojo':1.05,'toji':0.7}[name]*{'gojo':0.98}.get(name,1.08),0,1)                       # high-key like the reference
    rgb=np.stack([a*0.96,a*0.99,a*1.03],-1)
    y,x=np.mgrid[0:D,0:D]; r=np.hypot(x-D/2+.5,y-D/2+.5)/(D/2); ang=np.arctan2(y-D/2,x-D/2)
    rgb*=(1-0.45*np.clip((r-0.55)/0.4,0,1)**1.6)[...,None]       # inner edge shade
    # warm rim light on the right/top-right inner edge
    rim=np.clip((r-0.80)/0.15,0,1)**2*np.clip(np.cos(ang+0.5),0,1)**2*warm
    rgb+=rim[...,None]*np.array([1.0,0.72,0.30])*0.9
    # thin silver border
    ring=(r>0.955)&(r<=1.0); light=0.6+0.4*np.cos(ang+2.3)
    rgb[ring]=(np.stack([light,light,light*1.03],-1)*0.95)[ring]
    out=(np.clip(rgb,0,1)*255).astype(np.uint8)
    alpha=(np.clip((1.0-r)*D/2+0.5,0,1)*255).astype(np.uint8)
    return Image.fromarray(np.dstack([out,alpha]),'RGBA')
if __name__=='__main__':
    for n in CROPS: avatar(n).save(n+'2.png')
