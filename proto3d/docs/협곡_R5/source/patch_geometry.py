"""R5 surgical changes to the R4 mesh: east summit entry and the existing J2/C1 inner corner.
No new holds, no movement-rule changes, no extra disconnected mesh components.
"""
import json,math,sys,struct
from pathlib import Path
R=Path(sys.argv[1]).resolve();J=json.loads((R/'baseline/R4_mesh.json').read_text());P=J['vertices'];changes=[]
for i,p in enumerate(P):
 x,y,z=p;nx,ny,nz=x,y,z;tags=[]
 # Trim just the narrow east crest. Keep the rest of the summit undulating.
 if 3.75<x<4.36 and 2.3<y<5.2 and z>15.8:
  # The two existing crest rows share their neighbour's gently sloping level.
  nz=16.13+(y-2.65)*.19;tags.append('summit_east_crest')
 # A continuous bevel within the J2/C1 intersection, not an attached hold.
 if -2.045<x<-1.94 and 1.97<y<2.33 and 6.05<z<6.45:
  nx=-1.986+math.tan(math.radians(50))*(y-2.034);tags.append('J2_inner_bevel')
 if tags:
  q=[round(nx,3),round(ny,3),round(nz,3)];P[i]=q;changes.append(dict(vertex=i,old=p,new=q,regions=tags,displacement_m=math.dist(p,q)))
(R/'mesh.json').write_text(json.dumps(J,separators=(',',':')))
(R/'checks/mesh_patch.json').write_text(json.dumps(dict(allowed_regions=['summit east crest: X3.75..4.36,Y2.3..5.2,Z>15.8','J2 corner: X-2.045..-1.94,Y1.97..2.33,Z6.05..6.45'],changed_vertices=len(changes),changes=changes),indent=2))
# Fast exact-coordinate update of collision for iterative measurement. Production art is re-exported by Blender.
src=R/'baseline/crag_Collision_R4.glb';b=bytearray(src.read_bytes());L=struct.unpack_from('<I',b,12)[0];g=json.loads(b[20:20+L]);binstart=20+L+8
mapping={tuple(round(c,4) for c in e['old']):e['new'] for e in changes}
for n in g['nodes']:
 if n.get('name')!='GraniteCrag_Collision':continue
 for pr in g['meshes'][n['mesh']]['primitives']:
  a=g['accessors'][pr['attributes']['POSITION']];v=g['bufferViews'][a['bufferView']];off=binstart+v.get('byteOffset',0)+a.get('byteOffset',0);stride=v.get('byteStride',12)
  for k in range(a['count']):
   o=off+k*stride;xx,zz,neg_y=struct.unpack_from('<3f',b,o);q=mapping.get(tuple(round(c,4) for c in (xx,-neg_y,zz)))
   if q:struct.pack_into('<3f',b,o,q[0],q[2],-q[1])
(R/'crag/crag_Collision.glb').write_bytes(b)
print('R5 mesh patch',len(changes),'vertices')
