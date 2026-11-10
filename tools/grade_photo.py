import cv2,numpy as np
im=cv2.imread('up4.png').astype(np.float32)/255.0   # BGR
# 1) gentle S-curve contrast
s=im*im*(3-2*im); im=0.72*im+0.28*s
# 2) split toning: teal shadows, warm highlights (golden-hour look)
lum=(0.114*im[...,0]+0.587*im[...,1]+0.299*im[...,2])[...,None]
sh=np.clip(1-lum/0.45,0,1); hi=np.clip((lum-0.55)/0.45,0,1)
im=im+sh*np.array([0.035,0.012,-0.025])+hi*np.array([-0.04,0.0,0.045])
im=np.clip(im,0,1)
# 3) vibrance: boost low-saturation colours more, keep skin natural
hsv=cv2.cvtColor((im*255).astype(np.uint8),cv2.COLOR_BGR2HSV).astype(np.float32)
sat=hsv[...,1]/255.0; hsv[...,1]=np.clip(255*(sat+0.18*sat*(1-sat)),0,255)
im=cv2.cvtColor(hsv.astype(np.uint8),cv2.COLOR_HSV2BGR).astype(np.float32)/255.0
# 4) soft vignette
h,w=im.shape[:2]; Y,X=np.ogrid[:h,:w]
r=np.sqrt(((X-w/2)/(w/2))**2+((Y-h/2)/(h/2))**2); v=1-0.22*np.clip(r-0.55,0,1)**1.5
im=im*v[...,None]
out=(np.clip(im,0,1)*255+0.5).astype(np.uint8)
H=7680; W=int(round(w*H/h/2))*2
big=cv2.resize(out,(W,H),interpolation=cv2.INTER_LANCZOS4)
# light sharpening after resize
blur=cv2.GaussianBlur(big,(0,0),2.0); big=cv2.addWeighted(big,1.25,blur,-0.25,0)
cv2.imwrite('brother_8k.jpg',big,[cv2.IMWRITE_JPEG_QUALITY,94])
print(big.shape)
# before/after preview
src=cv2.imread('clean.png'); a=cv2.resize(src,(540,741)); b=cv2.resize(big,(540,741))
cv2.imwrite('compare.jpg',np.hstack([a,b]))
