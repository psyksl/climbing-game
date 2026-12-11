"""Exact camera-projected route guide over the delivered GLB render."""
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
import json,sys,math
import numpy as np
R=Path(sys.argv[1]);meta=json.loads((R/'shots/render_metadata.json').read_text());q=next(x for x in meta['shots'] if x['file']=='crag_front.png')
im=Image.open(R/'shots/crag_front.png').convert('RGB');w,h=im.size;canvas=Image.new('RGB',(w,h+166),(20,27,34));canvas.paste(im,(0,86));d=ImageDraw.Draw(canvas);font='/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc';bold='/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc';ft=ImageFont.truetype(bold,30);f=ImageFont.truetype(font,22)
d.text((30,18),'솔바람 암장 R1 · 설계 동선',font=ft,fill='white');d.text((820,27),'실제 게임 입력 검사 전 · 높이 13~14m',font=f,fill=(205,214,221))
colors=[(239,186,73),(79,168,228),(224,110,134)]
for route,color in zip(q['routes'],colors):
 pts=[(x,y+86) for x,y in route['points']];d.line(pts,fill=(20,25,30),width=7);d.line(pts,fill=color,width=3)
 for x,y in pts[1:-1]:d.ellipse((x-4,y-4,x+4,y+4),fill=color,outline=(25,30,35),width=1)
 x,y=pts[0];label=route['label'];box=d.textbbox((0,0),label,font=f);tw=box[2];d.rounded_rectangle((x-tw/2-10,y+10,x+tw/2+10,y+48),radius=8,fill=(20,27,34));d.text((x-tw/2,y+13),label,font=f,fill=color)
 if route['id']=='hard':
  J=json.loads((R/'crag/crag.json').read_text());hard=next(r for r in J['routes'] if r['id']=='hard')
  camera=np.array(q['camera']);at=np.array(q['at']);fw=(at-camera)/np.linalg.norm(at-camera);right=np.cross(fw,[0,0,1]);right/=np.linalg.norm(right);up=np.cross(right,fw)
  def project(p):
   v=np.array(p)-camera
   return (w*.5+np.dot(v,right)*w/q['scale'],h*.5-np.dot(v,up)*w/q['scale']+86)
  detour=[next(s for s in hard['stops'] if s['id']=='hard_10')['p'],hard['alternative_stops'][0]['p'],next(s for s in hard['stops'] if s['id']=='hard_11')['p']]
  ap=[project(p) for p in detour];orange=(255,203,77)
  for aa,bb in zip(ap,ap[1:]):
   L=math.dist(aa,bb);steps=max(1,int(L/6))
   for k in range(0,steps,2):
    a0=(aa[0]+(bb[0]-aa[0])*k/steps,aa[1]+(bb[1]-aa[1])*k/steps);b0=(aa[0]+(bb[0]-aa[0])*min(k+1,steps)/steps,aa[1]+(bb[1]-aa[1])*min(k+1,steps)/steps);d.line((a0,b0),fill=orange,width=3)
  x,y=ap[1];d.ellipse((x-5,y-5,x+5,y+5),fill=orange);d.text((x+12,y-14),'우회',font=f,fill=orange,stroke_width=2,stroke_fill=(25,30,35))
d.text((30,h+113),'주 동선 최대 높이 차  쉬움 0.57m  ·  보통 0.75m  ·  어려움 1.00m(한 곳, 0.5m씩의 옆 우회 턱 포함)',font=f,fill=(222,229,234))
canvas.save(R/'shots/crag_routes.png',optimize=True)
