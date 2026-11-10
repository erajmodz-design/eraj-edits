import cv2,numpy as np,sys
im=cv2.imread(sys.argv[1]); g=cv2.cvtColor(im,cv2.COLOR_BGR2GRAY)
r=np.where(g.mean(1)>14)[0]; r=r[(r>im.shape[0]*0.25)&(r<im.shape[0]*0.75)]
im=im[r.min()+2:r.max()-1]; h,w=im.shape[:2]
hsv=cv2.cvtColor(im,cv2.COLOR_BGR2HSV); m=np.zeros((h,w),np.uint8)
for b in sys.argv[3:]:
  x0,y0,x1,y1=[float(v) for v in b.split(',')]; x0,x1=int(x0*w),int(x1*w); y0,y1=int(y0*h),int(y1*h)
  sub=np.zeros_like(m); sub[y0:y1,x0:x1]=1
  t=((hsv[...,2]>170)&(hsv[...,1]<80)).astype(np.uint8)*sub
  dark=((hsv[...,2]<90)).astype(np.uint8)*sub
  m|=cv2.dilate(t,np.ones((5,5)),iterations=2)*sub
  m|=cv2.dilate(dark&cv2.dilate(t,np.ones((15,15))),np.ones((3,3)))
cv2.imwrite(sys.argv[2],cv2.inpaint(im,m*255,7,cv2.INPAINT_TELEA))
