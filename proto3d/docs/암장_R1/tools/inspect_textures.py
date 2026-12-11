"""Inspect actual embedded glTF images without relying on the source PNGs."""
import json,struct,io,sys
from pathlib import Path
from PIL import Image
r=Path(sys.argv[1]);b=(r/'crag/crag.glb').read_bytes();n=struct.unpack_from('<I',b,12)[0];j=json.loads(b[20:20+n]);start=20+n+8;out=[]
for i,im in enumerate(j.get('images',[])):
 assert 'uri' not in im,'external texture'
 v=j['bufferViews'][im['bufferView']];off=start+v.get('byteOffset',0);raw=b[off:off+v['byteLength']];p=Image.open(io.BytesIO(raw));out.append({'index':i,'name':im.get('name'),'size':list(p.size),'mode':p.mode,'mime':im['mimeType'],'bytes':len(raw)})
 assert max(p.size)<=(1024 if 'ground' in im.get('name','').lower() else 2048)
assert len(out)<=6
(r/'checks/texture_validation.json').write_text(json.dumps({'embedded_only':True,'images':out},indent=2));print(out)
