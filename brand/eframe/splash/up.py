import torch,torch.nn as nn,torch.nn.functional as F,numpy as np,sys
from PIL import Image
class RDB(nn.Module):
    def __init__(s,f=64,g=32):
        super().__init__()
        s.conv1=nn.Conv2d(f,g,3,1,1);s.conv2=nn.Conv2d(f+g,g,3,1,1);s.conv3=nn.Conv2d(f+2*g,g,3,1,1);s.conv4=nn.Conv2d(f+3*g,g,3,1,1);s.conv5=nn.Conv2d(f+4*g,f,3,1,1);s.l=nn.LeakyReLU(.2,True)
    def forward(s,x):
        x1=s.l(s.conv1(x));x2=s.l(s.conv2(torch.cat((x,x1),1)));x3=s.l(s.conv3(torch.cat((x,x1,x2),1)));x4=s.l(s.conv4(torch.cat((x,x1,x2,x3),1)))
        return s.conv5(torch.cat((x,x1,x2,x3,x4),1))*.2+x
class RRDB(nn.Module):
    def __init__(s):super().__init__();s.rdb1=RDB();s.rdb2=RDB();s.rdb3=RDB()
    def forward(s,x):return s.rdb3(s.rdb2(s.rdb1(x)))*.2+x
class Net(nn.Module):
    def __init__(s,nb=6):
        super().__init__();s.conv_first=nn.Conv2d(3,64,3,1,1);s.body=nn.Sequential(*[RRDB() for _ in range(nb)]);s.conv_body=nn.Conv2d(64,64,3,1,1)
        s.conv_up1=nn.Conv2d(64,64,3,1,1);s.conv_up2=nn.Conv2d(64,64,3,1,1);s.conv_hr=nn.Conv2d(64,64,3,1,1);s.conv_last=nn.Conv2d(64,3,3,1,1);s.l=nn.LeakyReLU(.2,True)
    def forward(s,x):
        f=s.conv_first(x);f=f+s.conv_body(s.body(f))
        f=s.l(s.conv_up1(F.interpolate(f,scale_factor=2,mode='nearest')));f=s.l(s.conv_up2(F.interpolate(f,scale_factor=2,mode='nearest')))
        return s.conv_last(s.l(s.conv_hr(f)))
m=Net();sd=torch.load('/opt/esrgan/RealESRGAN_x4plus_anime_6B.pth',map_location='cpu');sd=sd.get('params_ema',sd.get('params',sd));m.load_state_dict(sd);m.eval()
im=np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(np.float32)/255
x=torch.from_numpy(im).permute(2,0,1)[None]
T=256;P=16;_,_,H,W=x.shape;out=torch.zeros(1,3,H*4,W*4)
torch.set_num_threads(8)
with torch.no_grad():
  for y in range(0,H,T):
    for xx in range(0,W,T):
      y0,x0=max(y-P,0),max(xx-P,0);y1,x1=min(y+T+P,H),min(xx+T+P,W)
      o=m(x[:,:,y0:y1,x0:x1])
      oy,ox=(y-y0)*4,(xx-x0)*4;h,w=min(T,H-y)*4,min(T,W-xx)*4
      out[:,:,y*4:y*4+h,xx*4:xx*4+w]=o[:,:,oy:oy+h,ox:ox+w]
Image.fromarray((out[0].clamp(0,1).permute(1,2,0).numpy()*255+.5).astype(np.uint8)).save(sys.argv[2])
