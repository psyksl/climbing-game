"""Editable natural granite asset. Hairline ribbons are strictly visual-only geometry."""
import bpy,bmesh,sys,json,math,random,hashlib
from pathlib import Path
from mathutils import Vector
from collections import defaultdict
R=Path(sys.argv[sys.argv.index('--')+1]).resolve();OUT=R/'piton';J=json.loads((R/'mesh.json').read_text(encoding='utf-8'));D=json.loads((OUT/'piton.json').read_text(encoding='utf-8'));rng=random.Random(24001)
bpy.ops.wm.read_factory_settings(use_empty=True);scene=bpy.context.scene;collections={}
for n in ['01_Granite_Cliff','02_Ground_and_Talus','03_Grasses','04_Visual_Only_Seams','90_Collision','98_Export','99_Lighting']:
 c=bpy.data.collections.new(n);scene.collection.children.link(c);collections[n]=c
ALL=[];SOLID=[];images={}
def image(name,noncolor=False):
 if name not in images:images[name]=bpy.data.images.load(str(R/'textures'/name));images[name].pack()
 im=images[name]
 if noncolor:im.colorspace_settings.name='Non-Color'
 return im

def mat(name,stem=None,color=(1,1,1,1)):
 m=bpy.data.materials.new(name);m.use_nodes=True;nodes=m.node_tree.nodes;links=m.node_tree.links;p=nodes.get('Principled BSDF');p.inputs['Roughness'].default_value=.89
 vc=nodes.new('ShaderNodeVertexColor');vc.layer_name='ArtTint';mix=nodes.new('ShaderNodeMixRGB');mix.blend_type='MULTIPLY';mix.inputs[0].default_value=1;links.new(vc.outputs['Color'],mix.inputs[2])
 if stem:
  t=nodes.new('ShaderNodeTexImage');t.image=image('granite_scan_basecolor.png' if stem=='granite' else stem+'_basecolor.png');links.new(t.outputs['Color'],mix.inputs[1])
  rough=nodes.new('ShaderNodeTexImage');rough.image=image(stem+'_roughness.png',True);links.new(rough.outputs['Color'],p.inputs['Roughness'])
  normal=nodes.new('ShaderNodeTexImage');normal.image=image(stem+'_normal.png',True);nm=nodes.new('ShaderNodeNormalMap');nm.inputs['Strength'].default_value=.32;links.new(normal.outputs['Color'],nm.inputs['Color']);links.new(nm.outputs['Normal'],p.inputs['Normal'])
 else:
  links.new(vc.outputs['Color'],p.inputs['Base Color']);return m
 links.new(mix.outputs['Color'],p.inputs['Base Color']);return m
ROCK=mat('Weathered_Granite','granite');CAV=mat('Granite_Crack_Interior','granite');GROUND=mat('Stony_Ground','ground');GRASS=mat('Dry_Grass',color=(.24,.29,.12,1));SEAM=mat('Hairline_Mineral_Seams',color=(.016,.012,.008,1));SEAM.use_backface_culling=False

def tint(p):
 x,y,z=p;v=.88+.07*math.sin(x*.4+z*.12)+.035*math.cos(z*.6-x*.2);c=Vector((v,v*.97,v*.9));damp=max(0,1-z/1.7)*(.10+.08*math.sin(x*.8)**2);c=c.lerp(Vector((.35,.36,.27)),damp)
 rain=(.5+.5*math.sin(x*.85+.12*math.sin(z*.3)))**10*min(.11,max(0,z/100));c*=1-rain
 return (*c,1)
def mesh(name,P,T,material,collection,colors=None,uvkind=None,smooth=False,solid=False,face_materials=None):
 me=bpy.data.meshes.new(name);me.from_pydata(P,[],T);me.update();ob=bpy.data.objects.new(name,me);collections[collection].objects.link(ob);me.materials.append(material)
 if face_materials is not None:
  me.materials.append(CAV)
  for p,m in zip(me.polygons,face_materials):p.material_index=m
 if uvkind:
  uv=me.uv_layers.new(name='UVMap')
  for p in me.polygons:
   for li in p.loop_indices:
    x,y,z=me.vertices[me.loops[li].vertex_index].co
    q=(x/3,y/3) if uvkind=='ground' or abs(p.normal.z)>.65 else (y/3.8,z/3.8) if abs(p.normal.x)>.7 else (x/3.8,z/3.8);uv.data[li].uv=q
 ca=me.color_attributes.new(name='ArtTint',type='FLOAT_COLOR',domain='CORNER')
 for p in me.polygons:
  p.use_smooth=smooth and p.material_index==0
  for li in p.loop_indices:
   vi=me.loops[li].vertex_index;c=colors[vi] if colors else (1,1,1,1)
   if face_materials is not None and p.material_index==1:c=(.67,.65,.60,1)
   ca.data[li].color=tuple(max(0,min(1,x)) for x in c)
 me.color_attributes.active_color=ca;me.color_attributes.render_color_index=0
 ALL.append(ob)
 if solid:SOLID.append(ob)
 return ob
rock=mesh('PitonCrag',J['vertices'],J['triangles'],ROCK,'01_Granite_Cliff',[tint(p) for p in J['vertices']],uvkind='rock',smooth=True,solid=True,face_materials=J['face_materials'])
# Preserve sharp cavity boundaries while smoothing broad faces.
bm=bmesh.new();bm.from_mesh(rock.data)
for e in bm.edges:
 if len(e.link_faces)==2 and (e.link_faces[0].material_index!=e.link_faces[1].material_index or e.calc_face_angle()>.65):e.smooth=False
bm.to_mesh(rock.data);bm.free()
P=[(-24,-24,-.4),(24,-24,-.4),(24,24,-.4),(-24,24,-.4),(-24,-24,0),(24,-24,0),(24,24,0),(-24,24,0)];T=[]
for a,b,c,d in [(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]:T.extend([(a,b,c),(a,c,d)])
mesh('Flat_Belay_Ground',P,T,GROUND,'02_Ground_and_Talus',[(.69,.65,.56,1)]*8,uvkind='ground',solid=True)
for i in range(30):
 x=rng.choice([-1,1])*rng.uniform(4.1,8.5);y=rng.uniform(-7.0,-4.5);s=rng.uniform(.14,.55)
 bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1,radius=1);temp=bpy.context.object;pp=[]
 for v in temp.data.vertices:
  q=v.co;f=1+rng.uniform(-.15,.15);pp.append((x+q.x*s*1.4*f,y+q.y*s*f,s*.30+q.z*s*.67*f))
 tt=[tuple(p.vertices) for p in temp.data.polygons];bpy.data.objects.remove(temp,do_unlink=True);mesh('Rockfall_%02d'%i,pp,tt,ROCK,'02_Ground_and_Talus',[tint(p) for p in pp],uvkind='rock',solid=True)
for i in range(50):
 x=rng.uniform(-9,9);y=rng.uniform(-7,5)
 if abs(x)<6.5 and y>-4:continue
 pp=[];tt=[]
 for k in range(5):
  a=rng.random()*math.tau;dx,dy=math.cos(a),math.sin(a);h=rng.uniform(.1,.32);off=len(pp);pp.extend([(x-dy*.014,y+dx*.014,0),(x+dy*.014,y-dx*.014,0),(x+dx*.13,y+dy*.13,h)]);tt.append((off,off+1,off+2))
 mesh('Grass_%02d'%i,pp,tt,GRASS,'03_Grasses',[(.192,.261,.084,1)]*len(pp))
seam_audit=[]
for seam in D['piton_seams']:
 pp=[];tt=[];points=[Vector(p) for p in seam['points']]
 for i,p in enumerate(points):
  n=Vector(seam['normals'][i]);tangent=(points[min(i+1,len(points)-1)]-points[max(0,i-1)]).normalized();side=n.cross(tangent).normalized();width=seam['visual_width_m']*(.93+.07*math.sin(i*1.7))
  pp.extend([tuple(p-side*width/2+n*.0008),tuple(p+side*width/2+n*.0008)])
 for k in range(len(points)-1):a=k*2;b=a+1;c=b+2;d=a+2;tt.extend([(a,b,c),(a,c,d)])
 mesh('VISUAL_ONLY_'+seam['id'],pp,tt,SEAM,'04_Visual_Only_Seams',[(.016,.012,.008,1)]*len(pp));seam_audit.append(dict(id=seam['id'],visual_vertices=len(pp),visual_width_max_m=seam['visual_width_m'],collision_geometry_added=0))
# All physical parts use exactly the same source triangles; seam/grass decals never enter collision.
COLL=[]
for ob in SOLID:
 c=ob.copy();c.data=ob.data.copy();c.name='COL_'+ob.name;collections['90_Collision'].objects.link(c);c.hide_render=True;c.display_type='WIRE';COLL.append(c)
# Ready-to-edit native scene; game uses its own lighting.
world=bpy.data.worlds.new('Clear Granite Morning');scene.world=world;world.use_nodes=True;world.node_tree.nodes['Background'].inputs['Color'].default_value=(.64,.73,.84,1);world.node_tree.nodes['Background'].inputs['Strength'].default_value=.38
scene.render.engine='CYCLES';scene.cycles.samples=24;scene.cycles.use_denoising=False;scene.render.threads_mode='FIXED';scene.render.threads=4;scene.render.resolution_x=1200;scene.render.resolution_y=1600;scene.render.resolution_percentage=100;scene.view_settings.view_transform='AgX';scene.view_settings.look='AgX - Medium High Contrast'
def aim(ob,p):ob.rotation_euler=(Vector(p)-ob.location).to_track_quat('-Z','Y').to_euler()
for name,typ,pos,power,col in [('Low_Morning_Sun','SUN',(-18,-15,25),3.,(1,.85,.66)),('Sky_Fill','AREA',(8,-7,22),1500,(.74,.85,1))]:
 d=bpy.data.lights.new(name,typ);o=bpy.data.objects.new(name,d);collections['99_Lighting'].objects.link(o);o.location=pos;aim(o,(0,1,8));d.energy=power;d.color=col
 if typ=='SUN':d.angle=.10
 else:d.size=14
bpy.ops.object.camera_add(location=(0,-29,9));cam=bpy.context.object;cam.name='Camera_Front';cam.data.lens=38;aim(cam,(0,.8,9));scene.camera=cam
for label,p in [('Belay_Point',D['belay_position']),('Goal_Position',D['goal_position'])]:
 e=bpy.data.objects.new(label,None);e.location=p;collections['99_Lighting'].objects.link(e)
# Batch scenery for the delivered GLB while leaving the native file editable.
groups=defaultdict(list)
for ob in ALL:groups[tuple(m.name for m in ob.data.materials)].append(ob)
EXPORT=[];TEMP=[]
for mats,objects in groups.items():
 if len(objects)==1:EXPORT+=objects;continue
 copies=[]
 for ob in objects:
  c=ob.copy();c.data=ob.data.copy();collections['98_Export'].objects.link(c);copies.append(c)
 bpy.ops.object.select_all(action='DESELECT')
 for o in copies:o.select_set(True)
 bpy.context.view_layer.objects.active=copies[0];bpy.ops.object.join();o=bpy.context.object;o.name='Environment_'+mats[0];EXPORT.append(o);TEMP.append(o)
bpy.ops.object.select_all(action='DESELECT')
for o in EXPORT:
 o.select_set(True);o.data.color_attributes.active_color=o.data.color_attributes['ArtTint'];o.data.color_attributes.render_color_index=0
bpy.context.view_layer.objects.active=rock;bpy.ops.export_scene.gltf(filepath=str(OUT/'piton.glb'),export_format='GLB',use_selection=True,export_yup=True,export_apply=True,export_vertex_color='ACTIVE',export_all_vertex_colors=False)
for o in TEMP:bpy.data.objects.remove(o,do_unlink=True)
bpy.ops.object.select_all(action='DESELECT')
for o in COLL:o.select_set(True)
bpy.context.view_layer.objects.active=COLL[0];bpy.ops.export_scene.gltf(filepath=str(OUT/'piton_Collision.glb'),export_format='GLB',use_selection=True,export_yup=True,export_apply=True,export_materials='NONE',export_normals=False,export_texcoords=False,export_vertex_color='NONE')
collections['90_Collision'].hide_render=True;collections['90_Collision'].hide_viewport=True
# Store uncut sources and original carving tools as a hidden editable reference.
ref=bpy.data.collections.new('00_Geology_Source_and_Cutters');scene.collection.children.link(ref)
with bpy.data.libraries.load(str(R/'Piton_Geology_Source_R1.blend'),link=False) as (src,dst):dst.objects=[n for n in src.objects if n.startswith('Cutter_') or n=='Uncut_Cliff_Source']
for o in dst.objects:ref.objects.link(o);o.hide_render=True;o.hide_set(True)
ref.hide_render=True;ref.hide_viewport=True
bpy.ops.object.select_all(action='DESELECT');rock.select_set(True);bpy.context.view_layer.objects.active=rock;bpy.ops.file.pack_all();bpy.ops.wm.save_as_mainfile(filepath=str(R/'Granite_Piton_Crag_R1.blend'))
(R/'checks/art_build.json').write_text(json.dumps(dict(editable_objects=len(ALL),export_meshes=len(EXPORT),physics_parts=len(COLL),seams=seam_audit,images=list(images),visual_only_seams=True,preinstalled_pitons=0,ropes=0,hammers=0,old_bolts=0,visual_sha256=hashlib.sha256((OUT/'piton.glb').read_bytes()).hexdigest()),indent=2), encoding='utf-8')
(OUT/'scene_lighting.json').write_text(json.dumps(dict(theme='Wild granite piton wall',sun=dict(position_game=[-18,25,15],intensity=3,color='#ffecd0'),ambient_intensity=.38,ground_height=0,notes=['GLB contains no preinstalled pitons, ropes or hammers.','Hairline ribbon geometry is visual only.','Use piton_seams points/normals for attachment; collision remains smooth.']),indent=2), encoding='utf-8')
print('PITON_ASSET_EXPORTED')
