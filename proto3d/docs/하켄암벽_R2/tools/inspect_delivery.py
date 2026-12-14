import sys,json,hashlib,struct,io
from pathlib import Path
from PIL import Image
from glb_tools import load
r=Path(sys.argv[1]);fresh=Path(sys.argv[2])
def sig(file,names=None):
 out=[]
 for m in load(file):
  if names is not None and m['name'] not in names:continue
  for p in m['primitives']:
   v=p['attributes']['POSITION'];out.extend(tuple(sorted(tuple(round(float(x),5) for x in q) for q in v[t])) for t in p['triangles'])
 return sorted(out)
visible=r/'piton/piton.glb';collision=r/'piton/piton_Collision.glb';names=[m['name'] for m in load(visible) if 'Grass' not in m['name'] and 'Seam' not in m['name']];assert sig(visible,names)==sig(collision)
b=visible.read_bytes();L=struct.unpack_from('<I',b,12)[0];g=json.loads(b[20:20+L]);start=20+L+8;images=[]
for im in g['images']:
 assert 'uri' not in im;v=g['bufferViews'][im['bufferView']];off=start+v.get('byteOffset',0);raw=b[off:off+v['byteLength']];p=Image.open(io.BytesIO(raw));name=im.get('name','');limit=1024 if 'ground' in name else 2048;assert max(p.size)<=limit
 images.append(dict(name=name,size=p.size,sha256=hashlib.sha256(raw).hexdigest()))
assert len(images)==6
repeat=[]
for name in ['mesh.json','piton/piton.glb','piton/piton_Collision.glb','piton/piton.json']:
 a=hashlib.sha256((r/name).read_bytes()).hexdigest();b=hashlib.sha256((fresh/name).read_bytes()).hexdigest();assert a==b,name;repeat.append(dict(file=name,sha256=a,identical=True))
seam_colors=[q['attributes']['COLOR_0'] for m in load(visible) if 'Seam' in m['name'] for q in m['primitives']];assert seam_colors and max(float(c[:,:3].max()) for c in seam_colors)<.02
(r/'checks/delivery_geometry.json').write_text(json.dumps(dict(all_solid_visual_and_collision_triangles_identical=True,max_surface_error_m=0,hairlines_are_visual_only=True,exported_hairline_color_is_dark=True,embedded_images=images,fresh_folder_rebuild=repeat),indent=2), encoding='utf-8');print('PITON_DELIVERY_GEOMETRY_VALIDATED',len(images),'embedded textures')
