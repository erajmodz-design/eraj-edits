from PIL import Image, ImageDraw, ImageFilter, ImageOps, ImageEnhance
import numpy as np, json
OX,OY,S0=180,140,720; OUT=1080; k=OUT/S0
up=Image.open('logo4x.png').convert('RGB').crop((OX*4,OY*4,(OX+S0)*4,(OY+S0)*4)).resize((OUT,OUT),Image.LANCZOS)
def P(x,y): return ((x-OX)*k,(y-OY)*k)
def fmt(cmds): return " ".join(c if isinstance(c,str) else "%.1f %.1f"%P(*c) for c in cmds)
UP=fmt(["M",(275,742),"C",(262,640),(300,560),(380,522),"S",(560,482),(622,430),"S",(700,322),(738,286)])
RIGHT=fmt(["M",(275,746),"L",(735,746)])
ARROW=[P(*p) for p in [(662,168),(862,272),(716,378),(636,338)]]
# feather to the splash background
bgc=(10,11,13); fm=Image.new('L',(OUT,OUT),0); ImageDraw.Draw(fm).ellipse((120,170,OUT-120,OUT-60),255); fm=fm.filter(ImageFilter.GaussianBlur(120))
def feather(img): b=Image.new('RGB',(OUT,OUT),bgc); b.paste(img,(0,0),fm); return b
full=feather(up)
# base: neon area greyed + darkened (unlit groove); arrow area -> background
nm=Image.new('L',(OUT,OUT),0); d=ImageDraw.Draw(nm)
import re
def pts(path):  # sample the path roughly via svgpath-less approach: draw with many segments
    return None
d.polygon(ARROW,fill=255)
nm_arrow=nm.filter(ImageFilter.GaussianBlur(8))
# neon groove mask from saturation, dilated
hsv=np.asarray(up.convert('HSV')).astype(int); sat=((hsv[...,1]>70)&(hsv[...,2]>70)).astype(np.uint8)*255
sm=Image.fromarray(sat).filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.GaussianBlur(6))
grey=ImageEnhance.Brightness(ImageOps.grayscale(up).convert('RGB')).enhance(.55)
base=Image.composite(grey,up,sm)

def cub(p0,p1,p2,p3,n=40):
    return [tuple((1-t)**3*a+3*(1-t)**2*t*b+3*(1-t)*t*t*c+t**3*d for a,b,c,d in zip(p0,p1,p2,p3)) for t in [i/n for i in range(n+1)]]
A=[P(*q) for q in [(275,742),(262,640),(300,560),(380,522)]]
r1=(2*A[3][0]-A[2][0],2*A[3][1]-A[2][1]); B=[A[3],r1,P(560,482),P(622,430)]
r2=(2*B[3][0]-B[2][0],2*B[3][1]-B[2][1]); C=[B[3],r2,P(700,322),P(738,286)]
line=cub(*A)+cub(*B)+cub(*C)
pm=Image.new('L',(OUT,OUT),0); ImageDraw.Draw(pm).line(line,fill=255,width=70,joint='curve'); pm=pm.filter(ImageFilter.GaussianBlur(14))
from PIL import ImageChops
sm2=ImageChops.lighter(sm,pm)
base=Image.composite(grey,up,sm2)
import cv2
am=np.array(nm.filter(ImageFilter.MaxFilter(31)))
inp=cv2.inpaint(np.array(base)[:,:,::-1].copy(),am,25,cv2.INPAINT_TELEA)[:,:,::-1]
base=Image.composite(Image.fromarray(inp).filter(ImageFilter.GaussianBlur(3)),base,Image.fromarray(am).filter(ImageFilter.GaussianBlur(10)))
feather(base).save('base.webp',quality=90); full.save('full.webp',quality=90)
json.dump({"up":UP,"right":RIGHT,"arrow":" ".join("%.1f,%.1f"%p for p in ARROW)},open('paths.json','w'))
print(open('paths.json').read())
