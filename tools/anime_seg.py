import onnxruntime as ort, numpy as np, cv2
_s=None
def sess():
    global _s
    if _s is None:
        o=ort.SessionOptions(); o.intra_op_num_threads=4
        _s=ort.InferenceSession('/opt/animeseg/isnetis.onnx',o,providers=['CPUExecutionProvider'])
    return _s
def mask(img,S=1024):
    h,w=img.shape[:2]; r=S/max(h,w); nh,nw=int(h*r),int(w*r)
    x=np.zeros((S,S,3),np.float32); y0=(S-nh)//2; x0=(S-nw)//2
    x[y0:y0+nh,x0:x0+nw]=cv2.resize(img,(nw,nh)).astype(np.float32)/255
    m=sess().run(None,{sess().get_inputs()[0].name:x.transpose(2,0,1)[None]})[0][0,0]
    m=m[y0:y0+nh,x0:x0+nw]; return np.clip(cv2.resize(m,(w,h)),0,1)
