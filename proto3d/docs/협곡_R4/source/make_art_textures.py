"""Original procedural tile maps and cutout foliage textures, no external art."""
from pathlib import Path
import sys,math
import numpy as np
from PIL import Image,ImageDraw,ImageFilter,ImageFont
R=Path(sys.argv[1]).resolve();T=R/'textures';T.mkdir(exist_ok=True)
def noise(n,seed,levels):
 r=np.random.default_rng(seed);a=np.zeros((n,n),dtype=np.float32)
 for k,v in levels:a+=(np.asarray(Image.fromarray((r.random((k,k))*255).astype('uint8')).resize((n,n),Image.Resampling.BICUBIC)).astype(float)/255-.5)*v
 return a
n=2048;b=noise(n,33,[(6,.45),(20,.35),(70,.2),(300,.15)]);f=noise(n,39,[(350,.4),(1024,.4),(2048,.2)])
y,x=np.mgrid[0:n,0:n];streak=np.sin(x/n*16+y/n*4+noise(n,4,[(12,1.)])*4)*.014
c=np.array([.48,.50,.48])[None,None,:]+b[:,:,None]*.17+f[:,:,None]*.10+streak[:,:,None]
r=np.random.default_rng(51).random((n,n));c[r>.985]+=.06;c[r<.022]-=.07
Image.fromarray((np.clip(c,0,1)*255).astype('uint8')).save(T/'granite_basecolor.png')
h=noise(n,83,[(80,.3),(300,.45),(1200,.25)])*.0009;gy,gx=np.gradient(h);v=np.stack([-gx/(4/n),gy/(4/n),np.ones_like(gx)],axis=-1);v/=np.linalg.norm(v,axis=-1)[:,:,None]
Image.fromarray(((v*.5+.5)*255).astype('uint8')).save(T/'granite_normal.png');Image.fromarray((np.clip(.82+b*.1-f*.08,.65,.95)*255).astype('uint8')).save(T/'granite_roughness.png')
n=1024;a=noise(n,34,[(8,.3),(48,.4),(256,.2),(1024,.15)]);c=np.array([.46,.43,.36])[None,None,:]+a[:,:,None]*.25
Image.fromarray((np.clip(c,0,1)*255).astype('uint8')).save(T/'ground_basecolor.png');Image.new('RGB',(n,n),(128,128,255)).save(T/'ground_normal.png');Image.fromarray((np.clip(.92+a*.07,0,1)*255).astype('uint8')).save(T/'ground_roughness.png')
# A needle-bearing branch sprite; layered cards form a genuinely three-dimensional crown.
n=512;im=Image.new('RGBA',(n,n));d=ImageDraw.Draw(im);rr=np.random.default_rng(197)
base=(256,486);d.line((base,(255,48)),fill=(77,69,44,255),width=5)
for i in range(44):
 yy=65+i*9;extent=(1-abs(yy-270)/280)*185
 for sign in [-1,1]:
  ex=256+sign*extent*rr.uniform(.75,1.15);ey=yy-rr.uniform(22,65);d.line(((256,yy),(ex,ey)),fill=(69,75,43,255),width=3)
  for t in np.linspace(.12,1,14):
   bx=256+(ex-256)*t;by=yy+(ey-yy)*t;L=rr.uniform(20,46)*(1-t*.25);green=rr.integers(-14,17)
   for k in [-1,1]:
    tx=bx+sign*L*.60+k*L*.22;ty=by-L*.7+k*L*.27
    d.line(((bx,by),(tx,ty)),fill=(int(61+green),int(91+green),int(48+green*.5),255),width=2)
im.save(T/'pine_needles.png')
print('PROCEDURAL_TEXTURES_READY; original granite_scan_basecolor.png is preserved')
