import numpy as np, sys
from PIL import Image, ImageDraw, ImageFilter, ImageOps, ImageEnhance
import os
U=os.environ.get('AVATAR_DIR','avatars/')  # folder with the owner's avatar pictures
D=560  # sprite size
# name: file, (cx, cy, side)
CROPS={'mahoraga':('972af870',(282,395,560)),
       'sukuna':('4024ac11',(300,160,320)),
       'itadori':('4e19467a',(215,180,360)),
       'gojo':('32eb7517',(720,370,600))}
def avatar(name):
    f,(cx,cy,s)=CROPS[name]
    im=Image.open(U+f+'-image.jpg').convert('RGB')
    box=(cx-s//2,cy-s//2,cx+s//2,cy+s//2)
    im=im.crop(box).resize((D,D),Image.LANCZOS)
    g=ImageOps.grayscale(im)
    g=ImageOps.autocontrast(g,cutoff=1)
    a=np.asarray(g).astype(np.float32)/255
    a=np.clip((a-0.5)*1.25+0.52,0,1)**1.1           # contrast
    rgb=np.stack([a*0.97,a*0.99,a*1.03],-1)            # cool tint
    # inner vignette / edge shade
    y,x=np.mgrid[0:D,0:D]; r=np.hypot(x-D/2+.5,y-D/2+.5)/(D/2)
    rgb*= (1-0.35*np.clip((r-0.6)/0.4,0,1)**1.5)[...,None]
    # rim: metal ring outer 1.0, inner 0.9
    ang=np.arctan2(y-D/2,x-D/2)
    light=0.55+0.45*np.cos(ang+2.3)          # lit top-left
    ring=(r>0.905)&(r<=1.0)
    t=(r-0.905)/0.095
    bevel=np.sin(np.clip(t,0,1)*np.pi)
    metal=np.clip(0.25+0.75*light*(0.5+0.5*bevel),0,1)
    rgb[ring]=np.stack([metal*0.95,metal*0.97,metal],-1)[ring]
    # thin dark line between photo and ring
    dl=(r>0.885)&(r<=0.905); rgb[dl]*=0.25
    out=(np.clip(rgb,0,1)*255).astype(np.uint8)
    alpha=np.clip((1.0-r)*D/2+0.5,0,1)*255   # AA edge
    return Image.fromarray(np.dstack([out,alpha.astype(np.uint8)]),'RGBA')
if __name__=='__main__':
    ims=[avatar(n) for n in CROPS]
    sheet=Image.new('RGB',(D*4,D),(10,13,18))
    for i,a in enumerate(ims): sheet.paste(a,(i*D,0),a); a.save(list(CROPS)[i]+'.png')
    sheet.resize((D*2,D//2)).save('avatars_preview.jpg')
