import cv2,numpy as np,sys
img=cv2.imread(sys.argv[1])[0:1254,0:1254]; img=cv2.resize(img,(1000,1000),interpolation=cv2.INTER_AREA)
sm=img.copy()
for _ in range(3): sm=cv2.bilateralFilter(sm,9,50,9)
g=cv2.cvtColor(sm,cv2.COLOR_BGR2GRAY).astype(np.float32)
g=cv2.normalize(g,None,0,255,cv2.NORM_MINMAX)
H,W=g.shape; yy,xx=np.mgrid[0:H,0:W]
# halftone dots, 45deg grid
p=5; u=(xx+yy)/np.sqrt(2); v=(xx-yy)/np.sqrt(2)
d=np.sqrt(((u%p)-p/2)**2+((v%p)-p/2)**2)/(p/2*1.414)
tone=np.where(d<0.55,0,255)  # dot screen
out=np.full_like(g,255)
out[g<105]=tone[g<105]          # midtones -> screentone
out[g<38]=0                      # shadows -> solid black
out[g>=105]=255                  # lights -> paper white
# ink lines
gr=cv2.medianBlur(cv2.cvtColor(img,cv2.COLOR_BGR2GRAY),5)
e=cv2.adaptiveThreshold(gr,255,cv2.ADAPTIVE_THRESH_MEAN_C,cv2.THRESH_BINARY,11,5)
out=np.minimum(out,e).astype(np.uint8)
res=cv2.cvtColor(out,cv2.COLOR_GRAY2BGR)
# red accent where original is strongly red (brand colour #ff1f3d)
b,gg,r=[c.astype(int) for c in cv2.split(img)]
loose=((r>85)&(gg<55)&(b<75)&(r>2.2*gg+20)); strict=((r>140)&(gg<40)&(b<70)&(r-gg>130))
yy2=np.arange(r.shape[0])[:,None]*np.ones(r.shape[1])[None,:]
mask=np.where(yy2>r.shape[0]*0.42,loose,strict).astype(np.uint8)*255
mask=cv2.GaussianBlur(cv2.dilate(mask,np.ones((3,3))),(5,5),0)/255.0
red=np.zeros_like(res); red[:]=(61,31,255)
res=(res*(1-mask[...,None])+red*mask[...,None]*np.maximum(out[...,None]/255.0,0.25)).astype(np.uint8)
res=cv2.resize(res,(720,720),interpolation=cv2.INTER_AREA)
cv2.imwrite(sys.argv[2],res,[cv2.IMWRITE_JPEG_QUALITY,90])
