"""R5 local summit and J2 revision of the R4 wild granite gorge: original curved geology and sparse major joints.
Run blender -b -t 4 --python-exit-code 1 --python build_art_scene.py -- <root>
"""
import bpy,bmesh,json,sys,math,random,hashlib,struct
from pathlib import Path
from mathutils import Vector
R=Path(sys.argv[sys.argv.index('--')+1]).resolve();TEX=R/'textures';OUT=R/'crag';rr=random.Random(2363)
J=json.loads((R/'mesh.json').read_text())
bpy.ops.wm.read_factory_settings(use_empty=True);scene=bpy.context.scene
COL={}
for n in ['01_Climbing_Rock','02_Granite_Ridge','03_Forest_Floor','04_Pines','05_Undergrowth','06_Trail_Objects','89_Gameplay_Collision','90_Collision','98_Export_Batches','99_Lighting']:
 c=bpy.data.collections.new(n);scene.collection.children.link(c);COL[n]=c
ALL=[];SUPP=[]
def put(ob,collection):
 for c in list(ob.users_collection):c.objects.unlink(ob)
 COL[collection].objects.link(ob);return ob
images={}
def tex(name,noncolor=False):
 if name not in images:images[name]=bpy.data.images.load(str(TEX/name));images[name].pack()
 im=images[name]
 if noncolor:im.colorspace_settings.name='Non-Color'
 return im

def material(name,stem=None,leaf=False,color=(1,1,1,1)):
 m=bpy.data.materials.new(name);m.use_nodes=True;n=m.node_tree.nodes;l=m.node_tree.links;p=n.get('Principled BSDF');p.inputs['Roughness'].default_value=.88
 vc=n.new('ShaderNodeVertexColor');vc.layer_name='ArtTint'
 if stem:
  node=n.new('ShaderNodeTexImage');node.image=tex('granite_scan_basecolor.png' if stem=='granite' else stem+'_basecolor.png');mix=n.new('ShaderNodeMixRGB');mix.blend_type='MULTIPLY';mix.inputs[0].default_value=1;l.new(node.outputs['Color'],mix.inputs[1]);l.new(vc.outputs['Color'],mix.inputs[2]);l.new(mix.outputs[0],p.inputs['Base Color'])
  for suffix,socket in [('roughness','Roughness'),('normal',None)]:
   im=n.new('ShaderNodeTexImage');im.image=tex(stem+'_'+suffix+'.png',True)
   if socket:l.new(im.outputs['Color'],p.inputs[socket])
   else:
    no=n.new('ShaderNodeNormalMap');no.inputs['Strength'].default_value=.25;l.new(im.outputs['Color'],no.inputs['Color']);l.new(no.outputs['Normal'],p.inputs['Normal'])
 else:l.new(vc.outputs['Color'],p.inputs['Base Color'])
 return m
ROCK=material('Weathered_Granite','granite');CAV=material('Recessed_granite_shadow','granite');GROUND=material('Forest_Floor','ground');BARK=material('Pine_Bark');FERN=material('Fern_Leaves');WOOD=material('Weathered_Trail_Wood');METAL=material('Trail_Hardware');FABRIC=material('Climber_Backpack');ROPE=material('Coiled_Rope');CROWN=material('Pine_Crown_Volumes')
LEAF=bpy.data.materials.new('Pine_Needles_Cutout');LEAF.use_nodes=True;n=LEAF.node_tree.nodes;l=LEAF.node_tree.links;p=n.get('Principled BSDF');im=n.new('ShaderNodeTexImage');im.image=tex('pine_needles.png');vc=n.new('ShaderNodeVertexColor');vc.layer_name='ArtTint';mix=n.new('ShaderNodeMixRGB');mix.blend_type='MULTIPLY';mix.inputs[0].default_value=1;l.new(im.outputs['Color'],mix.inputs[1]);l.new(vc.outputs['Color'],mix.inputs[2]);l.new(mix.outputs[0],p.inputs['Base Color']);l.new(im.outputs['Alpha'],p.inputs['Alpha']);p.inputs['Roughness'].default_value=.92
try:LEAF.surface_render_method='DITHERED'
except:pass
LEAF.use_backface_culling=False
def rock_tint(p):
 x,y,z=p
 v=.83+.10*math.sin(x*.37+z*.21)+.06*math.cos(x*.8-z*.43)
 base=Vector((v,v*.96,v*.88))
 stain=(.5+.5*math.sin(x*.74+math.sin(z*.3)*1.7))**8*max(0,min(1,(z-1)/7))*.2
 base=base.lerp(Vector((.42,.36,.28)),stain)
 damp=max(0,1-z/2.3)*(.15+.15*math.sin(x*.6)**2)
 return (*base.lerp(Vector((.28,.31,.22)),damp),1)

def objmesh(name,verts,faces,mat,collection,colors=None,uvs=None,uvkind=None,smooth=False):
 me=bpy.data.meshes.new(name);me.from_pydata(verts,[],faces);me.update();ob=bpy.data.objects.new(name,me);COL[collection].objects.link(ob);me.materials.append(mat)
 if uvs is not None or uvkind:
  uv=me.uv_layers.new(name='UVMap')
  for po in me.polygons:
   for li in po.loop_indices:
    vi=me.loops[li].vertex_index;x,y,z=me.vertices[vi].co
    if uvs is not None:q=uvs[vi]
    elif uvkind=='ground':q=(x/2.8,y/2.8)
    elif abs(po.normal.z)>.65:q=(x/4,y/4)
    elif abs(po.normal.x)>.65:q=(y/4,z/4)
    else:q=(x/4,z/4)
    uv.data[li].uv=q
 if colors is not None:
  ca=me.color_attributes.new(name='ArtTint',type='FLOAT_COLOR',domain='CORNER')
  for po in me.polygons:
   for li in po.loop_indices:ca.data[li].color=colors[me.loops[li].vertex_index]
 if smooth:
  for p in me.polygons:p.use_smooth=True
 ALL.append(ob);return ob
# The main curved geology is the exact boolean-carved physics surface.
rock=objmesh('GraniteCrag',J['vertices'],J['triangles'][:J['rock_triangles']],ROCK,'01_Climbing_Rock');rock.data.materials.append(CAV)
for i,p in enumerate(rock.data.polygons):p.material_index=J['face_materials'][i]
bm=bmesh.new();bm.from_mesh(rock.data);bmesh.ops.delete(bm,geom=[v for v in bm.verts if not v.link_faces],context='VERTS');bm.to_mesh(rock.data);bm.free();rock.data.update()
# Smooth broad faces; preserve the hard boundary of each actual fissure.
for p in rock.data.polygons:p.use_smooth=(p.material_index==0)
bm=bmesh.new();bm.from_mesh(rock.data)
for e in bm.edges:
 if len(e.link_faces)==2 and (e.link_faces[0].material_index!=e.link_faces[1].material_index or e.calc_face_angle()>.6):e.smooth=False
bm.to_mesh(rock.data);bm.free()
for e in J['extra_rocks']:
 objmesh(e['name'],e['vertices'],e['triangles'],ROCK,'01_Climbing_Rock',[rock_tint(p) for p in e['vertices']],uvkind='rock')
 SUPP.append((e['name'],e['vertices'],e['triangles']))
# CustomData allocation invalidates older layer wrappers: finish UVs before adding colors.
uv=rock.data.uv_layers.new(name='UVMap')
for po in rock.data.polygons:
 for li in po.loop_indices:
  x,y,z=rock.data.vertices[rock.data.loops[li].vertex_index].co
  uv.data[li].uv=(x/4,y/4) if abs(po.normal.z)>.65 else (y/4,z/4) if abs(po.normal.x)>.65 else (x/4,z/4)
ca=rock.data.color_attributes.new(name='ArtTint',type='FLOAT_COLOR',domain='CORNER')
for po in rock.data.polygons:
 for li in po.loop_indices:
  v=rock.data.vertices[rock.data.loops[li].vertex_index].co;c=list(rock_tint(v))
  if po.material_index==1:
   f=.58 if po.normal.z>.6 else .27 if po.normal.z<-.4 else .35;c=[f,f*.98,f*.92,1]
  ca.data[li].color=c

def height(x,y):
 # Uneven outer wilderness, level accessible rockfall basin near the climb.
 if abs(x)<16 and -13<y<9:return 0.
 return max(0,y-9)*.22+max(0,abs(x)-16)*.06+.15*(math.sin(x*.23+y*.17)**2)
def path_dist(x,y):return 10
# Large forest floor: the whole climbing approach remains level at zero.
verts=[];faces=[];colors=[]
xs=list(range(-38,39,2));ys=list(range(-30,41,2))
for y in ys:
 for x in xs:
  z=height(x,y)
  if -11<x<11 and y<6 and y>-12:z=0
  verts.append((x,y,z));dist=path_dist(x,y);fade=max(0,min(1,(dist-.55)/1.3));v=.92+.1*math.sin(x*1.1+y*.8)
  brown=Vector((.34,.32,.25));green=Vector((.33,.36,.26));c=brown.lerp(green,.5+.5*math.sin(x*.37+y*.21))*v;colors.append((*c,1))
for j in range(len(ys)-1):
 for i in range(len(xs)-1):
  a=j*len(xs)+i;b=a+1;c=b+len(xs);d=a+len(xs);faces +=[(a,b,c),(a,c,d)]
floor=objmesh('Forest_Floor',verts,faces,GROUND,'03_Forest_Floor',colors,uvkind='ground',smooth=True)
# A lower-resolution closed supplementary ground collider, optional at import.
SV=[(x,y,height(x,y) if not(-11<x<11 and -12<y<6) else 0) for y in range(-30,41,5) for x in range(-38,39,4)];NX=len(range(-38,39,4));NY=len(range(-30,41,5));SF=[]
for j in range(NY-1):
 for i in range(NX-1):a=j*NX+i;SF +=[(a,a+1,a+1+NX),(a,a+1+NX,a+NX)]
# Close the coarse terrain volume; winding-number terrain queries require a closed shell.
N=len(SV);SV +=[(p[0],p[1],-2.0) for p in SV];SF +=[tuple(i+N for i in t[::-1]) for t in SF[:]]
boundary=list(range(NX))+[j*NX+NX-1 for j in range(1,NY)]+list(range((NY-1)*NX+NX-2,(NY-1)*NX-1,-1))+[j*NX for j in range(NY-2,0,-1)]
for a,b in zip(boundary,boundary[1:]+boundary[:1]):SF +=[(b,a,a+N),(b,a+N,b+N)]
SUPP.append(('Forest_Ground',SV,SF))

def boulder(name,pos,scale,seed,sub=2):
 rng=random.Random(seed);bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=sub,radius=1,location=pos);ob=bpy.context.object;ob.name=name;put(ob,'02_Granite_Ridge')
 for v in ob.data.vertices:
  q=v.co;f=1+.10*math.sin(q.x*5+q.z*3)+.07*math.cos(q.y*6-q.z*4)+rng.uniform(-.055,.055);v.co=Vector((q.x*scale[0],q.y*scale[1],q.z*scale[2]))*f
 ob.data.update();ob.data.materials.append(ROCK)
 uv=ob.data.uv_layers.new(name='UVMap')
 for po in ob.data.polygons:
  for li in po.loop_indices:
   v=ob.data.vertices[ob.data.loops[li].vertex_index].co+ob.location;x,y,z=v;uv.data[li].uv=(x/4,z/4) if abs(po.normal.y)>.5 else (y/4,z/4)
 ca=ob.data.color_attributes.new(name='ArtTint',type='FLOAT_COLOR',domain='CORNER')
 for po in ob.data.polygons:
  for li in po.loop_indices:ca.data[li].color=rock_tint(ob.data.vertices[ob.data.loops[li].vertex_index].co+ob.location)
 for po in ob.data.polygons:po.use_smooth=True
 ALL.append(ob)
 SUPP.append((name,[(tuple(v.co+ob.location)) for v in ob.data.vertices],[tuple(p.vertices) for p in ob.data.polygons]));return ob
# Angular rockfall apron; no padded shoulders or wall panels.
for i in range(85):
 x=rr.uniform(-19,18);y=rr.uniform(-7,9)
 if -12<x<11 and y<2 and abs(x+10)<1.3:continue
 if -6<x<7 and -11<y<2:continue
 s=rr.uniform(.12,.75)
 boulder('Rockfall_'+str(i),(x,y,height(x,y)+s*.25),(s*1.5,s,s*.7),200+i,1)
# Distant ridges provide scale, beyond the playable basin.
for i,(pos,sc) in enumerate([((-31,30,5),(13,12,13)),((32,38,6),(15,14,17)),((-8,39,7),(17,9,17))]):
 boulder('Distant_Buttress_'+str(i),pos,sc,900+i,2)
# Geometry collectors for compact tree trunks and curved boughs.
def add_tube(P,F,C,points,radii,col,sides=6):
 points=[Vector(p) for p in points];off=len(P)
 for i,p in enumerate(points):
  tangent=(points[min(i+1,len(points)-1)]-points[max(0,i-1)]).normalized();u=tangent.cross(Vector((0,1,0)))
  if u.length<.01:u=tangent.cross(Vector((1,0,0)))
  u.normalize();v=tangent.cross(u).normalized()
  for k in range(sides):
   a=math.tau*k/sides;P.append(tuple(p+radii[i]*(math.cos(a)*u+math.sin(a)*v)));C.append(col)
 for i in range(len(points)-1):
  for k in range(sides):a=off+i*sides+k;b=off+i*sides+(k+1)%sides;c=b+sides;d=a+sides;F.extend([(a,b,c),(a,c,d)])
 F.append(tuple(off+k for k in range(sides-1,-1,-1)));last=off+(len(points)-1)*sides;F.append(tuple(last+k for k in range(sides)))

bm=bmesh.new();bmesh.ops.create_icosphere(bm,subdivisions=1,radius=1.);bm.verts.ensure_lookup_table();IP=[tuple(v.co) for v in bm.verts];IF=[tuple(v.index for v in f.verts) for f in bm.faces];bm.free()
def pine(name,x,y,h,seed):
 rng=random.Random(seed);z=height(x,y)-.13;P=[];F=[];C=[];LP=[];LF=[];LC=[];UV=[];VP=[];VF=[];VC=[]
 lean=Vector((rng.uniform(-.6,.6),rng.uniform(-.4,.4),0));base=Vector((x,y,z))
 trunk=[base+Vector((0,0,h*t))+lean*(t*t) for t in [0,.3,.6,.82,1]]
 add_tube(P,F,C,trunk,[h*.023,h*.018,h*.012,h*.007,.025],(.12,.095,.06,1),8)
 for j in range(18):
  u=.43+.55*(j/18)**.65+rng.uniform(-.025,.025);ang=j*2.40+rng.uniform(-.5,.5);L=(1-u)**.6*h*.42+.35;start=base+Vector((0,0,h*u))+lean*u*u;direction=Vector((math.cos(ang),math.sin(ang),.18));end=start+direction*L
  mid=start+(end-start)*.55-Vector((0,0,L*.1));add_tube(P,F,C,[start,mid,end],[.09*(1-u)+.02,.035,.009],(.14,.11,.075,1),5)
  for t in [.58,.82,1.05]:
   centre=start+(end-start)*t+Vector((rng.uniform(-.25,.25),rng.uniform(-.25,.25),rng.uniform(-.1,.3)));size=(.7+.15*L)*(1.05-.25*u)
   o=len(VP)
   for vx,vy,vz in IP:
    f=1+.12*math.sin(vx*4+vz*3+j);VP.append(tuple(centre+Vector((vx*size*.70,vy*size*.56,vz*size*.32))*f));g=rng.uniform(.82,1.18);VC.append((.065*g,.105*g,.035*g,1))
   VF.extend([tuple(o+k for k in t) for t in IF])
   for card in range(3):
    a=ang+card*math.pi/3+rng.uniform(-.4,.4);right=Vector((math.cos(a),math.sin(a),rng.uniform(-.12,.12)));up=Vector((-.12*math.sin(a),.12*math.cos(a),1.));up.normalize();o=len(LP);ww=size*.58;hh=size*.90
    for v,uv0 in [(centre-right*ww-up*hh*.4,(0,0)),(centre+right*ww-up*hh*.4,(1,0)),(centre+right*ww+up*hh*.6,(1,1)),(centre-right*ww+up*hh*.6,(0,1))]:
     LP.append(tuple(v));UV.append(uv0);f=rng.uniform(.72,1.15);LC.append((f,f,f*.94,1))
    LF.extend([(o,o+1,o+2),(o,o+2,o+3)])
 ob=objmesh(name+'_Wood',P,F,BARK,'04_Pines',C,smooth=True);objmesh(name+'_Needles',LP,LF,LEAF,'04_Pines',LC,UV);objmesh(name+'_Crown',VP,VF,CROWN,'04_Pines',VC,smooth=True)
 # Only a low poly trunk in the optional collision asset.
 CP=[];CF=[];CC=[];add_tube(CP,CF,CC,trunk[:3],[h*.024,h*.019,h*.013],(1,1,1,1),6);SUPP.append((name+'_Trunk',CP,CF))
for i,(x,y,h) in enumerate([(-26,25,10),(-28,29,12),(23,29,11),(29,34,12),(-18,33,13),(17,37,12),(-5,37,10),(8,39,13)]):pine('Pine_%02d'%i,x,y,h,600+i)
# Clear trail, dense enough at the edges to frame the rock without hiding its cracks.
for i in range(55):
 x=rr.uniform(-25,25);y=rr.uniform(-22,20)
 if abs(x)<10.3 and y>-.8:continue
 if path_dist(x,y)<1.25 and y<0:continue
 z=height(x,y)
 if -11<x<11 and -12<y<6:z=0
 P=[];F=[];C=[]
 for j in range(rr.randint(7,11)):
  a=rr.random()*math.tau;L=rr.uniform(.16,.43);o=len(P);dx,dy=math.cos(a),math.sin(a);w=.014
  for p,c in [((x-dy*w,y+dx*w,z),(.20,.31,.10,1)),((x+dy*w,y-dx*w,z),(.23,.34,.12,1)),((x+dx*.18,y+dy*.18,z+L),(.40,.47,.22,1))]:P.append(p);C.append(c)
  F.append((o,o+1,o+2))
 objmesh('Grass_%03d'%i,P,F,FERN,'05_Undergrowth',C)
# Five readable fern rosettes on the near margins.
for i,(x,y) in enumerate([(-7.5,-10.5),(7.2,-8.5),(-11.,-3.5),(11.7,-6),(-4.,-15.)]):
 z=height(x,y)
 if -11<x<11 and -12<y<6:z=0
 P=[];F=[];C=[]
 for j in range(7):
  ang=j*math.tau/7+rr.random()*.3;direction=Vector((math.cos(ang),math.sin(ang),0));side=Vector((-direction.y,direction.x,0));L=rr.uniform(.55,.85)
  for k in range(2,15):
   t=k/16;cen=Vector((x,y,z))+direction*(L*t)+Vector((0,0,.50*math.sin(t*math.pi*.85)));leaf=L*.20*math.sin(t*math.pi)
   for sgn in [-1,1]:
    o=len(P);tip=cen+side*(leaf*sgn)+direction*.055
    for p in [cen-direction*.035,cen+direction*.035,tip]:P.append(tuple(p));C.append((.19+.08*t,.32+.10*t,.12+.03*t,1))
    F.append((o,o+1,o+2))
 objmesh('Fern_'+str(i),P,F,FERN,'05_Undergrowth',C)
# Recreate collision view layers for the editable project, and optional environment collisions.
COL['90_Collision'].hide_render=True
for name,P,F in SUPP:
 ob=objmesh('COL_'+name,P,F,BARK,'90_Collision',[(1,1,1,1)]*len(P));ob.display_type='WIRE';ob.hide_render=True;ALL.remove(ob)
# Original geological contact collision is preserved separately; the game export adds the environment.
# Scene setup, included in .blend; in-game lights/fog use scene_lighting.json.
world=bpy.data.worlds.new('Forest morning sky');scene.world=world;world.use_nodes=True;world.node_tree.nodes['Background'].inputs['Color'].default_value=(.63,.72,.81,1);world.node_tree.nodes['Background'].inputs['Strength'].default_value=.30
scene.render.engine='CYCLES';scene.cycles.samples=24;scene.cycles.use_denoising=False;scene.render.threads_mode='FIXED';scene.render.threads=4;scene.render.resolution_x=1560;scene.render.resolution_y=1040;scene.render.resolution_percentage=100;scene.view_settings.view_transform='AgX';scene.view_settings.look='AgX - Medium High Contrast'
def aim(o,p):o.rotation_euler=(Vector(p)-o.location).to_track_quat('-Z','Y').to_euler()
for name,typ,loc,power,col in [('Morning_Sun','SUN',(-22,-12,21),3.4,(1.,.82,.60)),('Sky_Fill','AREA',(8,-10,22),1400,(.68,.81,1.))]:
 d=bpy.data.lights.new(name,typ);o=bpy.data.objects.new(name,d);COL['99_Lighting'].objects.link(o);o.location=loc;aim(o,(0,2,6));d.energy=power;d.color=col
 if typ=='SUN':d.angle=.09
 else:d.size=16
bpy.ops.object.camera_add(location=(23,-32,10));cam=bpy.context.object;cam.name='Camera_Hero';put(cam,'99_Lighting');cam.data.lens=38;aim(cam,(0,2,7.5));scene.camera=cam
# A restrained depth haze, reproduced by the suggested Three.js fog values.
scene.view_layers[0].use_pass_mist=True;world.mist_settings.start=26;world.mist_settings.depth=100;world.mist_settings.falloff='LINEAR';scene.use_nodes=True;n=scene.node_tree.nodes;n.clear();rl=n.new('CompositorNodeRLayers');mix=n.new('CompositorNodeMixRGB');mix.blend_type='MIX';mix.inputs[2].default_value=(.42,.51,.46,1);out=n.new('CompositorNodeComposite');scene.node_tree.links.new(rl.outputs['Image'],mix.inputs[1]);fade=n.new('CompositorNodeMath');fade.operation='MULTIPLY';fade.inputs[1].default_value=.35;scene.node_tree.links.new(rl.outputs['Mist'],fade.inputs[0]);scene.node_tree.links.new(fade.outputs[0],mix.inputs[0]);scene.node_tree.links.new(mix.outputs[0],out.inputs[0])
# Freeze world transforms for portable GLB parsing, while preserving named edit collections.
bpy.ops.object.select_all(action='DESELECT')
for ob in ALL:ob.select_set(True)
bpy.context.view_layer.objects.active=rock;bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
# glTF normalized color accessors require [0,1]. Blender float paints may exceed 1;
# unchecked conversion to uint16 wraps and produces blue/magenta patches.
for ob in ALL:
 a=ob.data.color_attributes.get('ArtTint')
 if a:
  for v in a.data:v.color=tuple(max(0.,min(1.,c)) for c in v.color)
# Keep the native project editable, while batching identical materials for the game.
from collections import defaultdict
groups=defaultdict(list)
for ob in ALL:groups[tuple(m.name for m in ob.data.materials)].append(ob)
EXPORT=[];temporary=[]
for key,objects in groups.items():
 if len(objects)==1:EXPORT+=objects;continue
 copies=[]
 for ob in objects:
  c=ob.copy();c.data=ob.data.copy();COL['98_Export_Batches'].objects.link(c);copies.append(c)
 bpy.ops.object.select_all(action='DESELECT')
 for ob in copies:ob.select_set(True)
 bpy.context.view_layer.objects.active=copies[0];bpy.ops.object.join();merged=bpy.context.object;merged.name='Environment_'+key[0];EXPORT.append(merged);temporary.append(merged)
bpy.ops.object.select_all(action='DESELECT')
for ob in EXPORT:ob.select_set(True)
for ob in EXPORT:
 if ob.data.color_attributes.get('ArtTint'):
  ob.data.color_attributes.active_color=ob.data.color_attributes['ArtTint'];ob.data.color_attributes.render_color_index=list(ob.data.color_attributes).index(ob.data.color_attributes['ArtTint'])
paint_report=[]
for ob in EXPORT:
 a=ob.data.color_attributes.get('ArtTint')
 if not a:continue
 min_alpha=min(v.color[3] for v in a.data);max_alpha=max(v.color[3] for v in a.data);min_rgb=min(min(v.color[:3]) for v in a.data);max_rgb=max(max(v.color[:3]) for v in a.data)
 assert abs(min_alpha-1)<1e-5 and abs(max_alpha-1)<1e-5 and min_rgb>=0 and max_rgb<=1.00001,('Vertex paint corrupted',ob.name,min_alpha,max_alpha,min_rgb)
 paint_report.append(dict(object=ob.name,painted_corners=len(a.data),minimum_alpha=min_alpha,maximum_alpha=max_alpha))
(R/'checks/vertex_paint_validation.json').write_text(json.dumps(dict(all_valid=True,objects=paint_report),indent=2))
bpy.context.view_layer.objects.active=rock
bpy.ops.export_scene.gltf(filepath=str(OUT/'crag.glb'),export_format='GLB',use_selection=True,export_yup=True,export_apply=True,export_extras=False,export_vertex_color='ACTIVE',export_all_vertex_colors=False)
for ob in temporary:bpy.data.objects.remove(ob,do_unlink=True)
# Alpha-tested foliage is intentional for real-time depth sorting, standard glTF.
b=(OUT/'crag.glb').read_bytes();L=struct.unpack_from('<I',b,12)[0];g=json.loads(b[20:20+L]);binary=b[20+L:]
for m in g.get('materials',[]):
 if m['name']=='Pine_Needles_Cutout':m.update(alphaMode='MASK',alphaCutoff=.42,doubleSided=True)
j=json.dumps(g,separators=(',',':')).encode();j+=b' '*((-len(j))%4);payload=struct.pack('<I4s',len(j),b'JSON')+j+binary;(OUT/'crag.glb').write_bytes(struct.pack('<4sII',b'glTF',2,12+len(payload))+payload)
# Optional scenery collision file: not silently joined to the geological collision.
bpy.ops.object.select_all(action='DESELECT')
for ob in COL['90_Collision'].objects:ob.select_set(True)
bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
bpy.ops.export_scene.gltf(filepath=str(OUT/'environment_Collision.glb'),export_format='GLB',use_selection=True,export_yup=True,export_apply=True,export_materials='NONE',export_normals=False,export_texcoords=False,export_vertex_color='NONE',export_all_vertex_colors=False)
# The default map collision includes the new curved climbing rock plus the closed forest scene.
core=objmesh('GraniteCrag_Collision',J['vertices'],J['triangles'][:J['rock_triangles']],BARK,'98_Export_Batches');ALL.remove(core)
bpy.ops.object.select_all(action='DESELECT')
for ob in COL['90_Collision'].objects:ob.select_set(True)
core.select_set(True);bpy.context.view_layer.objects.active=core
bpy.ops.export_scene.gltf(filepath=str(OUT/'crag_Collision.glb'),export_format='GLB',use_selection=True,export_yup=True,export_apply=True,export_materials='NONE',export_normals=False,export_texcoords=False,export_vertex_color='NONE',export_all_vertex_colors=False)
bpy.data.objects.remove(core,do_unlink=True)
# The protected baseline collision is also visible as a separate native edit layer.
maincol=objmesh('COL_Geology_R5',J['vertices'],J['triangles'],BARK,'89_Gameplay_Collision',[(.12,.40,.8,1)]*len(J['vertices']));maincol.hide_render=True;maincol.display_type='WIRE';ALL.remove(maincol)
COL['89_Gameplay_Collision'].hide_render=True;COL['89_Gameplay_Collision'].hide_viewport=True;COL['90_Collision'].hide_viewport=True
source_collection=bpy.data.collections.new('00_Editable_Geology_Cutters');scene.collection.children.link(source_collection)
with bpy.data.libraries.load(str(R/'Geology_Source_R4.blend'),link=False) as (src,dst):dst.objects=[n for n in src.objects if n.startswith('Crack_Cutter_') or n=='Sculpt_Base_Uncut']
for o in dst.objects:
 source_collection.objects.link(o);o.hide_render=True;o.hide_set(True)
source_collection.hide_render=True;source_collection.hide_viewport=True
# Save a native editable project with all texture bytes packed into it.
bpy.ops.object.select_all(action='DESELECT');rock.select_set(True);bpy.context.view_layer.objects.active=rock
bpy.ops.file.pack_all();bpy.ops.wm.save_as_mainfile(filepath=str(R/'Wild_Gorge_R5.blend'))
config=dict(theme='Wild granite gorge R5',colorSpace='sRGB textures, linear lighting',fog=dict(type='Fog',color='#adc0b4',near=26,far=160),directionalLight=dict(position_game=[-22,30,18],color='#fff1da',intensity=2.8,shadowMap=1024),ambientLight=dict(sky='#d0ddeb',intensity=.30),recommended_exposure=1.,notes=['GLB contains geometry/materials, not render-only camera or light objects.','Native .blend includes editable lighting and a mist compositor.','Default crag_Collision already includes ground, talus and distant scenery. Do not load environment_Collision a second time.'])
(OUT/'scene_lighting.json').write_text(json.dumps(config,ensure_ascii=False,indent=2));(R/'checks/art_build.json').write_text(json.dumps(dict(visible_objects=len(ALL),exported_mesh_batches=len(EXPORT),optional_collision_objects=len(SUPP),rendered_geometry_source='crag.glb',scene_collision_sha256=hashlib.sha256((OUT/'crag_Collision.glb').read_bytes()).hexdigest(),vertex_colors_bake_macro_weathering=True),indent=2))
print('ART_SCENE_EXPORTED',len(ALL),str(OUT))
