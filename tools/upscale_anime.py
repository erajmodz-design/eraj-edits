import onnxruntime as ort,numpy as np,cv2,sys
s=ort.InferenceSession('/home/user/montage/models/anime6b.onnx')
im=cv2.imread(sys.argv[1])[...,::-1].astype(np.float32)/255.0
h,w,_=im.shape;T=192;P=12;out=np.zeros((h*4,w*4,3),np.float32)
for y in range(0,h,T):
  for x in range(0,w,T):
    y0,x0=max(0,y-P),max(0,x-P);y1,x1=min(h,y+T+P),min(w,x+T+P)
    t=im[y0:y1,x0:x1].transpose(2,0,1)[None]
    r=s.run(None,{'input':t})[0][0].transpose(1,2,0)
    ty,tx=min(T,h-y),min(T,w-x)
    out[y*4:(y+ty)*4,x*4:(x+tx)*4]=r[(y-y0)*4:(y-y0+ty)*4,(x-x0)*4:(x-x0+tx)*4]
out=np.clip(out,0,1)[...,::-1]*255
out=cv2.resize(out.astype(np.uint8),(3840,round(3840*h/w)),interpolation=cv2.INTER_LANCZOS4)
cv2.imwrite(sys.argv[2],out,[cv2.IMWRITE_PNG_COMPRESSION,6])
