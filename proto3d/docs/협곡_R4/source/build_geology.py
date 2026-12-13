"""R4 real macro geology: curved irregular monolith, seven large carved fissures.
No repeated lane/hold grid. All geometry and cavities are exported for physics.
"""
import bpy,bmesh,json,math,sys
from pathlib import Path
from mathutils import Vector
R=Path(sys.argv[sys.argv.index('--')+1]).resolve();(R/'crag').mkdir(exist_ok=True);(R/'checks').mkdir(exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
TX=[-14.,-11.,-8.,-5.,-2.,2.,4.,7.35,9.0,11.8,14.]
TZ=[.6,6.2,9.8,12.5,14.3,15.5,15.5,14.,14.,8.,.8]
def top(x):
 for a,b,za,zb in zip(TX,TX[1:],TZ,TZ[1:]):
  if x<=b:
   v=za+(zb-za)*(x-a)/(b-a)
   return v if 2<=x<=4 or 7.35<=x<=9 else v+.22*math.sin(x*2.6)+.15*math.sin(x*5.7)
 return TZ[-1]
def detailed_raw(x,z):return .10*z+1.18*math.sin(x*.36+z*.11+.55)+.57*math.sin(z*.39+x*.79)+.24*math.cos(x*1.83-z*.46)+.12*math.sin(x*3.8+z*1.27)+.35*abs(math.sin(x*.54-z*.29))
def raw(x,z):return .08*z+.90*math.sin(x*.22+.5)+.45*math.sin(z*.12+x*.15)
def front(x,z):
 y=raw(x,z)
 # The small entry lip is straight for gathering both hands; the rest of the wall is curved.
 if 7.35<=x<=9.0 and z>13.65:
  t=(x-7.35)/1.65;flat=raw(7.35,14)*(1-t)+raw(9.,14)*t;w=min(1,max(0,(z-13.65)/.35));y=y*(1-w)+flat*w
 return y
# One family of long oblique joints; two cross-cutting clefts. Seven openings in total.
SPECS=[
 dict(id='J1',label='하부 주 절리',a=[-11.5,1.55],b=[-4.,4.60],n=7,opening=[.09,.17,.12],depth=[.12,.22,.11],primary=True),
 dict(id='J2',label='중부 횡단 절리',a=[-4.8,5.10],b=[1.4,7.65],n=6,opening=[.12,.20,.10],depth=[.18,.24,.12],primary=True),
 dict(id='J3',label='상부 사선 균열',a=[.8,8.20],b=[6.4,10.55],n=6,opening=[.10,.15,.13],depth=[.14,.22,.15],primary=True),
 dict(id='J4',label='마지막 절리 띠',a=[5.8,11.08],b=[8.35,12.27],n=4,opening=[.13,.18,.11],depth=[.16,.21,.12],primary=True),
 dict(id='J5',label='능선 아래 짧은 갈라짐',a=[7.70,12.80],b=[8.85,13.25],n=3,opening=[.11,.15,.09],depth=[.13,.18,.11],primary=True),
 dict(id='C1',label='갈라진 중심 판',a=[-2.08,4.7],b=[-1.48,10.6],n=6,opening=[.24,.52,.17],depth=[.30,.65,.28],primary=False),
 dict(id='C2',label='우측 오래된 세로 절리',a=[10.35,3.0],b=[10.0,9.0],n=6,opening=[.17,.34,.12],depth=[.20,.42,.18],primary=False)]
# Front mesh follows the actual curved surface. A closed back fan avoids wasting collision triangles.
xs=sorted(set([round(-14+i*28/58,6) for i in range(59)]+TX+[8.175]));N=43;V=[];F=[]
for j in range(N):
 t=j/(N-1)
 for x in xs:
  z=-.18+(top(x)+.18)*t;V.append((x,front(x,z),z))
NX=len(xs)
for j in range(N-1):
 for i in range(NX-1):
  a=j*NX+i;b=a+1;c=b+NX;d=a+NX;F.extend([(a,b,c),(a,c,d)])
# Directed front boundary, checked using edge incidence rather than assumptions about the rows.
from collections import Counter
edges=Counter(tuple(sorted((a,b))) for f in F for a,b in zip(f,f[1:]+f[:1]));boundary=[]
for f in F:
 for a,b in zip(f,f[1:]+f[:1]):
  if edges[tuple(sorted((a,b)))]==1:boundary.append((a,b))
boundary_ids=sorted(set(i for e in boundary for i in e));previous={i:i for i in boundary_ids}
for ring in range(1,5):
 t=ring/4;current={}
 for i in boundary_ids:
  x,y,z=V[i];is_top=(i>=NX*(N-1));is_bottom=(i<NX)
  xx=x+(x/14)*.65*math.sin(math.pi*t)
  yy=y*(1-t)+(8+.4*math.sin(x*.7))*t
  zz=z+(0 if is_bottom else (1.05+.35*math.sin(x*1.8))*math.sin(math.pi*t) if is_top else .08*math.sin(z*1.4)*math.sin(math.pi*t))
  current[i]=len(V);V.append((xx,yy,zz))
 for a,b in boundary:F.extend([(previous[b],previous[a],current[a]),(previous[b],current[a],current[b])])
 previous=current
centre=len(V);V.append((0,8.5,7.4))
for a,b in boundary:F.append((previous[b],previous[a],centre))
me=bpy.data.meshes.new('Natural geology');me.from_pydata(V,[],F);me.update();ob=bpy.data.objects.new('NaturalCrag',me);bpy.context.collection.objects.link(ob)
rock=bpy.data.materials.new('Granite');cav=bpy.data.materials.new('Fracture interior');ob.data.materials.append(rock);ob.data.materials.append(cav)
# Preserve an editable uncut source in the native geology project.
source=ob.copy();source.data=ob.data.copy();source.name='Sculpt_Base_Uncut';bpy.context.collection.objects.link(source);source.hide_render=True;source.hide_set(True)
features=[]
for index,spec in enumerate(SPECS):
 a=Vector(spec['a']);b=Vector(spec['b']);delta=b-a;spec['n']=max(spec['n'],math.ceil(delta.length/.24)+1);side=Vector((-delta.y,delta.x)).normalized();stations=[]
 for k in range(spec['n']):
  t=k/(spec['n']-1);p=a+delta*t
  # Slight bends within the joint, not a row of identical diagonal cuts.
  if k and k<spec['n']-1:p+=side*(.08*math.sin(t*math.pi*4+index))
  def lerp3(q):return q[0]+(q[1]-q[0])*t*2 if t<=.5 else q[1]+(q[2]-q[1])*(t-.5)*2
  stations.append(dict(x=p.x,z=p.y,opening=lerp3(spec['opening']),depth=lerp3(spec['depth'])))
 # Closed tapered tips at each end.
 unit=delta.normalized();tip=.24 if spec['primary'] else .36
 left=a-unit*tip;right=b+unit*tip
 stations=[dict(x=left.x,z=left.y,opening=.022,depth=.03)]+stations+[dict(x=right.x,z=right.y,opening=.022,depth=.03)]
 pv=[];pf=[]
 for st in stations:
  x,z,o,d=st['x'],st['z'],st['opening'],st['depth']
  if spec['primary']:
   pv +=[(x,front(x,z)-.35,z),(x,front(x,z+o)-.35,z+o),(x,front(x,z+o)+d,z+o),(x,front(x,z)+d,z)]
  else:
   # A vertical cleft opens laterally, perpendicular to its geological direction.
   xx=x+o
   pv +=[(x,front(x,z)-.35,z),(xx,front(xx,z)-.35,z),(xx,front(xx,z)+d,z),(x,front(x,z)+d,z)]
 for j in range(len(stations)-1):
  for k in range(4):aa=j*4+k;bb=j*4+(k+1)%4;cc=bb+4;dd=aa+4;pf.append((aa,bb,cc,dd))
 pf +=[(3,2,1,0),(len(pv)-4,len(pv)-3,len(pv)-2,len(pv)-1)]
 cm=bpy.data.meshes.new(spec['id']);cm.from_pydata(pv,[],pf);cm.update();co=bpy.data.objects.new('Crack_Cutter_'+spec['id'],cm);bpy.context.collection.objects.link(co);cm.materials.append(rock);cm.materials.append(cav)
 # Fix cutter winding and set its surfaces to the interior material.
 bm=bmesh.new();bm.from_mesh(cm);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(cm);bm.free()
 for p in cm.polygons:p.material_index=1
 bpy.context.view_layer.objects.active=ob;ob.select_set(True);mod=ob.modifiers.new('Carve_'+spec['id'],'BOOLEAN');mod.operation='DIFFERENCE';mod.solver='FAST';mod.object=co
 result=bpy.ops.object.modifier_apply(modifier=mod.name);print('CARVE',spec['id'],result,len(ob.data.polygons));co.hide_render=True;co.hide_set(True)
 spec['stations']=stations;features.append(spec)
# Sculpt macro erosion after stable carving. Mapping preserves each recessed lip.
def detailed_front(x,z):
 y=detailed_raw(x,z)
 if 7.35<=x<=9.0 and z>13.65:
  t=(x-7.35)/1.65;flat=detailed_raw(7.35,14)*(1-t)+detailed_raw(9,14)*t;w=min(1,max(0,(z-13.65)/.35));y=y*(1-w)+flat*w
 return y
for v in ob.data.vertices:
 x,y,z=v.co;old=front(x,z);weight=max(0,min(1,(8-y)/max(.1,8-old-1)))
 v.co.y+=(detailed_front(x,z)-old)*weight
# Quantize exactly as the game converter does, then clean the boolean result.
bm=bmesh.new();bm.from_mesh(ob.data)
for v in bm.verts:v.co=Vector(tuple(round(c*1000)/1000 for c in v.co))
bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=.00001);bmesh.ops.dissolve_degenerate(bm,edges=list(bm.edges),dist=.00001)
# Dissolve only the intermediate front-rim vertices on the 1.65m entry plateau.
keep=[]
for v in bm.verts:
 x,y,z=v.co
 if 7.3501<x<8.9999 and abs(z-14)<.0011 and abs(y-detailed_front(x,14))<.003:keep.append(v)
if keep:bmesh.ops.dissolve_verts(bm,verts=keep,use_face_split=True,use_boundary_tear=False)
bmesh.ops.triangulate(bm,faces=list(bm.faces));bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(ob.data);bm.free();ob.data.update()
P=[tuple(v.co) for v in ob.data.vertices];T=[tuple(p.vertices) for p in ob.data.polygons];M=[p.material_index for p in ob.data.polygons]
edge=Counter(tuple(sorted((a,b))) for f in T for a,b in zip(f,f[1:]+f[:1]));bad=[(k,n) for k,n in edge.items() if n!=2]
(R/'checks/geology_build.json').write_text(json.dumps(dict(primary_fissures=5,cross_cutting_clefts=2,vertices=len(P),triangles=len(T),nonmanifold_edges=len(bad),features=features),ensure_ascii=False,indent=2));assert not bad,('Boolean topology',[(e,n,[P[i] for i in e]) for e,n in bad[:10]]);assert len(T)<13000,len(T)
# Ramp and natural talus platforms are separate closed rocks in the same physics world.
EXTRA=[]
def caprock(name,x,y,w,d,h,base=-.2):
 xy=[(-w/2+.22,-d/2),(w/2-.22,-d/2),(w/2,-d/2+.22),(w/2,d/2-.22),(w/2-.22,d/2),(-w/2+.22,d/2),(-w/2,d/2-.22),(-w/2,-d/2+.22)]
 p=[(x+a*(1.24+.16*math.sin(i*1.8)),y+b*(1.20+.13*math.cos(i*2.2)),base) for i,(a,b) in enumerate(xy)]+[(x+a,y+b,h+(.04*math.sin(i*2.1))) for i,(a,b) in enumerate(xy)];f=[]
 for j in range(8):k=(j+1)%8;f +=[(j,k,k+8),(j,k+8,j+8)]
 for j in range(1,7):f +=[(8,8+j,8+j+1),(0,j+1,j)]
 EXTRA.append(dict(name=name,vertices=p,triangles=f))
caprock('Talus_Lower',-4.9,-3.85,2.0,1.4,1.9)
caprock('Talus_Upper',-4.8,-1.8,1.9,1.4,3.6)
# A fallen weathered slab with jagged edges and a broken crown, not a planar ramp.
rv=[];rf=[]
stations=[(-9.8,.08,4.8,1.8),(-7.6,1.1,4.4,2.15),(-5.4,2.45,4.1,1.85),(-3.5,3.55,3.4,2.1),(-1.7,4.35,3.1,1.85),(.0,5.35,2.5,1.7),(1.5,6.10,1.8,1.3)]
for j,(y,z,x,w) in enumerate(stations):
 rv +=[(x-w*1.08,y,-.2),(x-w,y,z+.08*math.sin(j*2)),(x-.16,y-.1,z+.2),(x+w,y+.12,z-.10*math.cos(j)),(x+w*1.15,y,-.2)]
for j in range(len(stations)-1):
 for k in range(5):aa=j*5+k;bb=aa+5;cc=j*5+(k+1)%5+5;dd=j*5+(k+1)%5;rf +=[(aa,bb,cc),(aa,cc,dd)]
for j in range(1,4):rf.append((0,j,j+1));last=(len(stations)-1)*5;rf.append((last,last+j+1,last+j))
EXTRA.append(dict(name='Leaning_Granite_Slab',vertices=rv,triangles=rf))
# Recalculate normals for every extra rock and collect into the exported core collision.
for e in EXTRA:
 mm=bpy.data.meshes.new(e['name']);mm.from_pydata(e['vertices'],[],e['triangles']);mm.update();oo=bpy.data.objects.new(e['name'],mm);bpy.context.collection.objects.link(oo);mm.materials.append(rock);bm=bmesh.new();bm.from_mesh(mm);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(mm);bm.free();e['triangles']=[tuple(p.vertices) for p in mm.polygons]
 # Keep these as named parts in the core file, and as separate natural objects for art.
 EXTRA_P=e['vertices'];off=len(P);P.extend(EXTRA_P);T.extend([tuple(i+off for i in t) for t in e['triangles']]);M.extend([0]*len(e['triangles']))
# The final terrain grid and art use this exact low-resolution geometry.
(R/'mesh.json').write_text(json.dumps(dict(vertices=P,triangles=T,rock_triangles=len(ob.data.polygons),face_materials=M,features=features,extra_rocks=EXTRA,seed=2407),separators=(',',':')))
bpy.ops.object.select_all(action='DESELECT');ob.select_set(True)
for e in EXTRA:bpy.data.objects[e['name']].select_set(True)
bpy.context.view_layer.objects.active=ob;bpy.ops.export_scene.gltf(filepath=str(R/'crag/crag_Collision_Core.glb'),export_format='GLB',use_selection=True,export_yup=True,export_apply=True,export_materials='NONE',export_normals=False,export_texcoords=False,export_vertex_color='NONE')
bpy.ops.wm.save_as_mainfile(filepath=str(R/'Geology_Source_R4.blend'))
print('NATURAL_GEOLOGY_READY',len(T),'triangles; seven fissures')
