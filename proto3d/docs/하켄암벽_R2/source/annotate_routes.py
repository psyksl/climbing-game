"""Colored route hints on the actual GLB render, using Blender camera projections."""
import sys,json
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
R=Path(sys.argv[1]);P=json.loads((R/'checks/front_projection.json').read_text(encoding='utf-8'));im=Image.open(R/'piton/01_Piton_Front.png').convert('RGBA');layer=Image.new('RGBA',im.size);d=ImageDraw.Draw(layer)
fontfile=next((s for s in ['/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc','C:/Windows/Fonts/malgun.ttf','/System/Library/Fonts/AppleSDGothicNeo.ttc'] if Path(s).exists()),None)
font=ImageFont.truetype(fontfile,24) if fontfile else ImageFont.load_default();small=ImageFont.truetype(fontfile,18) if fontfile else font
colors={'A':(245,156,65,235),'B':(68,220,213,235)}
for route in ['A','B']:
 r=P[route];color=colors[route];points=[r['start']]+[s['pixel'] for s in r['stops'] if s['id']!='summit'];d.line([tuple(p) for p in points],fill=(*color[:3],125),width=3)
 for s in r['stops']:
  if s['kind']!='hand':continue
  x,y=s['pixel'];d.ellipse((x-5,y-5,x+5,y+5),fill=color,outline=(20,30,30,220),width=1)
 for sid,points in P['seams'].items():
  if not sid.startswith(route):continue
  d.line([tuple(p) for p in points],fill=color,width=5)
  x,y=points[-1];d.text((x+10,y),sid,font=small,fill=color,stroke_width=2,stroke_fill=(20,25,25,220))
 x,y=r['start'];d.text((x+12,y-15),route,font=font,fill=color,stroke_width=2,stroke_fill=(20,25,25,220))
d.line([tuple(p) for p in P['rest']],fill=(248,222,125,240),width=8)
d.rounded_rectangle((25,25,1175,175),radius=15,fill=(20,28,29,222));d.text((45,38),'R2  A · 하켄 길     B · 자유 등반 길',font=font,fill=(245,245,235));d.text((45,81),'8.3m 공유 턱에서 교체 · 정상에서 합류',font=font,fill=(248,222,125));d.text((45,125),'실제 GLB 렌더 위 설계 안내선 · 게임 주행 검증 전',font=small,fill=(220,225,224))
out=Image.alpha_composite(im,layer).convert('RGB');out.save(R/'piton/05_Piton_Routes_AB.png');print('R2_ROUTES_IMAGE_READY')
