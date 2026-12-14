"""Piton Crag R1: a closed granite monolith with two entirely hold-free wall bands.
Seams are metadata/visual decals only; never cut into collision.
"""
import bpy,bmesh,sys,json,math
from pathlib import Path
from mathutils import Vector
from collections import Counter
R=Path(sys.argv[sys.argv.index('--')+1]).resolve()
for name in ['piton','checks','shots']: (R/name).mkdir(exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
TOPX=[-6,-5.2,-4.1,-3.3,-2.4,-1.5,-.2,.15,1.95,2.4,3.4,4.2,5,6]
TOPZ=[16.8,17.5,18.4,18.1,18.5,18.05,17.8,17.8,17.8,17.8,18.2,18.4,17.7,17.1]
def top(x):
 for a,b,c,d in zip(TOPX,TOPX[1:],TOPZ,TOPZ[1:]):
  if x<=b:return c+(d-c)*(x-a)/(b-a)
 return TOPZ[-1]
def niche(x):
 a=abs(x)
 return .30 if a<=.8 else .30*(1-(a-.8)/.8) if a<1.6 else 0

def basefront(x,z,high=None):return .055*z+.08*math.sin(x*.45)+(niche(x) if (z>8.45 or (z==8.45 and high)) else 0)
def detail(x,z):return .28*math.sin(x*.55+.2)+.12*math.cos(x*.85)+.035*math.sin(x*1.8)+.025*math.sin(z*.3+x*.4)
def detailed_front(x,z,high=True):
 y=basefront(x,z,high)+detail(x,z)
 if .15<=x<=1.95 and z>17.2:
  t=(x-.15)/1.8;a=basefront(.15,17.8,True)+detail(.15,17.8);b=basefront(1.95,17.8,True)+detail(1.95,17.8);w=min(1,(z-17.2)/.6);y=y*(1-w)+(a+(b-a)*t)*w
 return y
xs=sorted(set([round(-6+i*.4,6) for i in range(31)]+TOPX+[-1.6,-.8,.8,1.6]));zs=sorted(set([-.2,0]+[round(i*.4,6) for i in range(1,42)]+[4,7.8,8.45,10,14.6,16.5]));rows=[]
for z in zs:
 rows.append((z,False))
 if z==8.45:rows.append((z,True))
rows.append((None,True));V=[];F=[];NX=len(xs)
for zz,hi in rows:
 for x in xs:
  z=top(x) if zz is None else zz;V.append((x,basefront(x,z,hi),z))
for j in range(len(rows)-2):
 for i in range(NX-1):a=j*NX+i;b=a+1;c=b+NX;d=a+NX;F.extend([(a,b,c),(a,c,d)])
# A single long upper boundary is authored before carving, preserving the mantle edge.
bottom=list(range((len(rows)-2)*NX,(len(rows)-1)*NX));upper=[(len(rows)-1)*NX+i for i,x in enumerate(xs) if not .1501<x<1.9499];F.append(tuple(bottom+upper[::-1]))
# Merge the zero-area part of the local inset step before closing the shell.
me=bpy.data.meshes.new('Piton source face');me.from_pydata(V,[],F);me.update();bm=bmesh.new();bm.from_mesh(me);bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=1e-6);bmesh.ops.dissolve_degenerate(bm,edges=list(bm.edges),dist=1e-6);bmesh.ops.delete(bm,geom=[v for v in bm.verts if not v.link_faces],context='VERTS');bmesh.ops.triangulate(bm,faces=list(bm.faces));bm.to_mesh(me);bm.free()
V=[tuple(v.co) for v in me.vertices];F=[tuple(p.vertices) for p in me.polygons];edges=Counter(tuple(sorted((a,b))) for f in F for a,b in zip(f,f[1:]+f[:1]));boundary=[]
for f in F:
 for a,b in zip(f,f[1:]+f[:1]):
  if edges[tuple(sorted((a,b)))]==1:boundary.append((a,b))
ids=sorted(set(i for e in boundary for i in e));previous={i:i for i in ids}
for ring in range(1,5):
 t=ring/4;current={}
 for i in ids:
  x,y,z=V[i];istop=abs(z-top(x))<1e-4;bottom=z<-.19
  xx=x+(x/6)*.20*math.sin(math.pi*t);yy=y*(1-t)+(4.6+.25*math.sin(x*.8))*t
  # The central summit remains a single flat surface all the way to the back.
  zz=z if -.2<=x<=2.4 or bottom else z+(.3+.12*math.sin(x))*math.sin(math.pi*t) if istop else z
  current[i]=len(V);V.append((xx,yy,zz))
 for a,b in boundary:F.extend([(previous[b],previous[a],current[a]),(previous[b],current[a],current[b])])
 previous=current
c=len(V);V.append((0,4.7,8.5))
for a,b in boundary:F.append((previous[b],previous[a],c))
me=bpy.data.meshes.new('Piton closed geology');me.from_pydata(V,[],F);me.update();ob=bpy.data.objects.new('PitonCrag',me);bpy.context.collection.objects.link(ob)
rock=bpy.data.materials.new('Granite');inside=bpy.data.materials.new('Crack interior');me.materials.append(rock);me.materials.append(inside)
bm=bmesh.new();bm.from_mesh(me);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(me);bm.free()
uncut=ob.copy();uncut.data=ob.data.copy();uncut.name='Uncut_Cliff_Source';bpy.context.collection.objects.link(uncut);uncut.hide_render=True;uncut.hide_set(True)
SPECS=[
 ('S1',[-1.2,1.5],[.9,1.73],[.085,.065],[.15,.11]),
 ('S2',[-.5,2.20],[.8,2.38],[.09,.075],[.18,.12]),
 ('S3',[-1.2,3.02],[1.2,2.84],[.07,.09],[.12,.16]),
 ('S4',[-.95,3.55],[.75,3.64],[.07,.065],[.16,.13]),
 ('M1',[-1.2,7.95],[1.,8.10],[.085,.07],[.16,.12]),
 ('M2',[-.725,9.15],[.825,9.22],[.085,.075],[.14,.11]),
 ('M3',[-.8,9.53],[1.6,9.62],[.065,.075],[.13,.17]),
 ('F1',[-.1,14.82],[2.1,15.0],[.09,.075],[.16,.12]),
 ('F2',[.4,15.55],[2.,15.70],[.075,.09],[.14,.18]),
 ('F3',[-.05,16.30],[2.45,16.42],[.10,.075],[.17,.12]),
 ('F4',[.425,17.08],[2.225,17.23],[.07,.09],[.13,.16])]
features=[]
for ident,a,b,op,dep in SPECS:
 # A long geological opening with closing wedges, never a projecting hold.
 dx,dz=b[0]-a[0],b[1]-a[1];L=math.hypot(dx,dz);ux,uz=dx/L,dz/L;tip=.16;n=2;stations=[]
 stations.append((a[0]-ux*tip,a[1]-uz*tip,.015,.012))
 for k in range(n):
  t=k/(n-1);stations.append((a[0]+dx*t,a[1]+dz*t,op[0]+(op[1]-op[0])*t,dep[0]+(dep[1]-dep[0])*t))
 stations.append((b[0]+ux*tip,b[1]+uz*tip,.015,.012));pv=[];pf=[]
 for x,z,o,d in stations:pv +=[(x,basefront(x,z)-.4,z),(x,basefront(x,z+o)-.4,z+o),(x,basefront(x,z+o)+d,z+o),(x,basefront(x,z)+d,z)]
 for j in range(len(stations)-1):
  for k in range(4):aa=j*4+k;bb=j*4+(k+1)%4;pf.append((aa,bb,bb+4,aa+4))
 pf +=[(3,2,1,0),tuple(range(len(pv)-4,len(pv)))]
 cm=bpy.data.meshes.new(ident);cm.from_pydata(pv,[],pf);cm.update();cm.materials.append(rock);cm.materials.append(inside);co=bpy.data.objects.new('Cutter_'+ident,cm);bpy.context.collection.objects.link(co)
 bm=bmesh.new();bm.from_mesh(cm);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(cm);bm.free()
 for p in cm.polygons:p.material_index=1
 bpy.context.view_layer.objects.active=ob;ob.select_set(True);mod=ob.modifiers.new('Recess_'+ident,'BOOLEAN');mod.operation='DIFFERENCE';mod.solver='FAST';mod.object=co;bpy.ops.object.modifier_apply(modifier=mod.name);co.hide_render=True;co.hide_set(True)
 features.append(dict(id=ident,a=a,b=b,opening_m=op,depth_m=dep,lower_edge_length_m=L,kind='inset crack'))
# Sculpt broad vertical granite ribs while preserving every cavity's inward depth.
for v in ob.data.vertices:
 x,y,z=v.co;old=basefront(x,z,True);w=max(0,min(1,(4.8-y)/max(.1,4.8-old-.4)));v.co.y+=(detailed_front(x,z,True)-old)*w
 # Shoulder taper is tiny in height derivative and absent in the playable centre.
 side=max(0,min(1,(abs(x)-3.5)/2.5));v.co.x-=math.copysign(side*(.90*max(0,z)/18+.025*math.sin(max(0,z)*.15)),x)
bm=bmesh.new();bm.from_mesh(ob.data)
for v in bm.verts:v.co=Vector(tuple(round(q*1000)/1000 for q in v.co))
bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=1e-5);bmesh.ops.dissolve_degenerate(bm,edges=list(bm.edges),dist=1e-5)
# Collapse tiny subdivisions along each authored lower lip, preserving its floor/front crease.
# This prevents short Boolean fragments from vanishing under the game's 15cm lip rule.
collapsed=0
for feature in features:
 ax,az=feature['a'];bx,bz=feature['b'];slope=(bz-az)/(bx-ax)
 def on_lip(v):
  x,y,z=v.co
  return ax-.002<=x<=bx+.002 and abs(z-(az+slope*(x-ax)))<.002 and abs(y-detailed_front(x,z))<.004
 for repeat in range(200):
  candidate=None
  for edge in bm.edges:
   if edge.calc_length()>=.18 or len(edge.link_faces)!=2 or {f.material_index for f in edge.link_faces}!={0,1}:continue
   if all(on_lip(v) for v in edge.verts):candidate=edge;break
  if candidate is None:break
  a,b=candidate.verts
  endpoint=lambda v:min(abs(v.co.x-ax),abs(v.co.x-bx))<.002
  keep=a if endpoint(a) or not endpoint(b) else b
  if endpoint(a) and endpoint(b):break
  bmesh.ops.pointmerge(bm,verts=[a,b],merge_co=keep.co.copy());collapsed+=1
bmesh.ops.dissolve_degenerate(bm,edges=list(bm.edges),dist=1e-5)
# The 1.8m mantle edge is already a single edge; do not dissolve away its crease.
bmesh.ops.triangulate(bm,faces=list(bm.faces));bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(ob.data);bm.free();ob.data.update()
P=[tuple(v.co) for v in ob.data.vertices];T=[tuple(p.vertices) for p in ob.data.polygons];M=[p.material_index for p in ob.data.polygons];E=Counter(tuple(sorted((a,b))) for f in T for a,b in zip(f,f[1:]+f[:1]));bad=[(e,n) for e,n in E.items() if n!=2];assert not bad,bad[:10];assert len(T)<13500,len(T)
# Project every seam point onto the exact quantized front triangles; no cuts are made here.
def surface(x,z):
 best=None
 for tri in T:
  a,b,c=[Vector(P[i]) for i in tri];normal=(b-a).cross(c-a)
  if normal.y>=-1e-8:continue
  den=(b.z-c.z)*(a.x-c.x)+(c.x-b.x)*(a.z-c.z)
  if abs(den)<1e-10:continue
  u=((b.z-c.z)*(x-c.x)+(c.x-b.x)*(z-c.z))/den;v=((c.z-a.z)*(x-c.x)+(a.x-c.x)*(z-c.z))/den;w=1-u-v
  if min(u,v,w)<-1e-7:continue
  y=u*a.y+v*b.y+w*c.y
  if best is None or y<best[0]:best=(y,tuple(normal.normalized()))
 assert best is not None,(x,z)
 return [x,best[0],z],list(best[1])
sections=[dict(id='blank1',z_from=4.,z_to=7.8,seams=['B1a','B1b']),dict(id='blank2',z_from=10.,z_to=14.6,seams=['B2a','B2b'])];seams=[]
for section in sections:
 lo,hi=section['z_from']-.3,section['z_to']-.2;n=math.ceil((hi-lo)/.29)
 for side,ident in zip([-.525,.525],section['seams']):
  points=[];normals=[]
  for k in range(n+1):
   t=k/n;z=lo+(hi-lo)*t
   if section['id']=='blank1':x=side+.028*math.sin(t*math.pi*2)+(0.007*math.sin(t*math.pi*6) if side>0 else 0)
   else:x=side+1.05*t+.012*math.sin(t*math.pi*2)+(0.003*math.sin(t*math.pi*4) if side>0 else 0)
   p,normal=surface(x,z);points.append(p);normals.append(normal)
  seams.append(dict(id=ident,section=section['id'],points=points,normals=normals,visual_width_m=.009,visual_relief_m=.0008))
(R/'mesh.json').write_text(json.dumps(dict(vertices=P,triangles=T,face_materials=M,rock_triangles=len(T),features=features,seed=24001),separators=(',',':')), encoding='utf-8')
(R/'piton/piton.json').write_text(json.dumps(dict(id='granite-piton-r1',revision=1,title='화강암 하켄 암벽',subtitle='자유 등반 · 두 민벽 · 대각선 실금 · 마지막 런아웃',height=max(p[2] for p in P),width=12,unit='meter',coordinate_system='Blender Z-up; front -Y; game=(x,z,-y)',start_position=[0,detailed_front(0,0)-2.4,0],goal_position=[1.05,detailed_front(1.05,17.8)+1.8,17.8],belay_position=[0,detailed_front(0,0)-1.2,0],piton_sections=sections,piton_seams=seams,routes=[],center=[0,1.8,9],camera=[18,-25,11],scale=24,design=dict(free_bands=[dict(id='start',z_from=1.3,z_to=4.,center_x=0,width_m=2),dict(id='middle',z_from=7.8,z_to=10.,center_x=0,width_m=2),dict(id='runout',z_from=14.6,z_to=17.8,center_x=1.05,width_m=2)],rest=dict(z=8.45,depth_m=.30,width_m=1.6,next_hand_height=9.15),summit=dict(front_x=[.15,1.95],height_m=17.8,flat_depth_m=1.8),interactive_hairlines=4,physical_free_cracks=len(features),piton_inventory_assigned_by_game=True),status=dict(geometry_checked=False,game_replay=False,human_playtest=False)),ensure_ascii=False,indent=2), encoding='utf-8')
(R/'checks/geology_build.json').write_text(json.dumps(dict(vertices=len(P),triangles=len(T),open_edges=len(bad),physical_cracks=len(features),seam_collision_cuts=0,collapsed_short_lip_edges=collapsed),indent=2), encoding='utf-8')
bpy.ops.wm.save_as_mainfile(filepath=str(R/'Piton_Geology_Source_R1.blend'));print('PITON_GEOLOGY_READY',len(T),'triangles')
