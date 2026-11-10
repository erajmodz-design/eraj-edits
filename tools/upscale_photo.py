import onnxruntime as ort,numpy as np,cv2,glob,time
f=glob.glob('/home/user/montage/models/esr/**/*.onnx',recursive=True)[0]
so=ort.SessionOptions(); so.intra_op_num_threads=4
s=ort.InferenceSession(f,so)
im=cv2.imread('clean.png')[...,::-1].astype(np.float32)/255.0
h,w,_=im.shape; T=128; P=12; ST=T-2*P
# pad image so tiles cover everything
ph=((h+ST-1)//ST)*ST+2*P; pw=((w+ST-1)//ST)*ST+2*P
pad=np.pad(im,((P,ph-h-P),(P,pw-w-P),(0,0)),mode='reflect')
out=np.zeros((h*4,w*4,3),np.float32); t0=time.time(); n=0
for y in range(0,h,ST):
  for x in range(0,w,ST):
    tile=pad[y:y+T,x:x+T].transpose(2,0,1)[None]
    r=s.run(None,{'image':tile})[0][0].transpose(1,2,0)
    hh=min(ST,h-y); ww=min(ST,w-x)
    out[y*4:(y+hh)*4,x*4:(x+ww)*4]=r[P*4:(P+hh)*4,P*4:(P+ww)*4]; n+=1
print('tiles',n,'sec',round(time.time()-t0,1))
cv2.imwrite('up4.png',(np.clip(out,0,1)[...,::-1]*255+0.5).astype(np.uint8))
