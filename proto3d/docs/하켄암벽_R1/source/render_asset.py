"""Render only the final exported GLB re-imported into an empty scene."""
import bpy,sys,json,hashlib
from pathlib import Path
from mathutils import Vector
R=Path(sys.argv[sys.argv.index('--')+1]).resolve();OUT=R/'piton';D=json.loads((OUT/'piton.json').read_text(encoding='utf-8'));bpy.ops.wm.read_factory_settings(use_empty=True);bpy.ops.import_scene.gltf(filepath=str(OUT/'piton.glb'));scene=bpy.context.scene
scene.render.engine='CYCLES';scene.cycles.samples=24;scene.cycles.use_denoising=False;scene.render.threads_mode='FIXED';scene.render.threads=4;scene.render.resolution_x=1200;scene.render.resolution_y=1600;scene.render.resolution_percentage=100;scene.view_settings.view_transform='AgX';scene.view_settings.look='AgX - Medium High Contrast'
w=bpy.data.worlds.new('Clear morning');scene.world=w;w.use_nodes=True;w.node_tree.nodes['Background'].inputs['Color'].default_value=(.64,.73,.84,1);w.node_tree.nodes['Background'].inputs['Strength'].default_value=.38

def aim(o,p):o.rotation_euler=(Vector(p)-o.location).to_track_quat('-Z','Y').to_euler()
for name,typ,pos,power,col in [('Sun','SUN',(-18,-15,25),3.,(1,.85,.66)),('Sky','AREA',(8,-7,22),1500,(.74,.85,1))]:
 d=bpy.data.lights.new(name,typ);o=bpy.data.objects.new(name,d);scene.collection.objects.link(o);o.location=pos;aim(o,(0,1,8));d.energy=power;d.color=col
 if typ=='SUN':d.angle=.10
 else:d.size=14
bpy.ops.object.camera_add();cam=bpy.context.object;scene.camera=cam;cam.data.clip_end=200
seam=D['piton_seams'][0];idx=len(seam['points'])//2;focus=Vector(seam['points'][idx]);normal=Vector(seam['normals'][idx]);shots=[('01_Piton_Front',(0,-29,9),(0,.8,9),38,(1200,1600)),('02_Piton_Side',(19,-16,11),(0,1.8,9),40,(1200,1600)),('04_Piton_Hairline_Close',tuple(focus+normal*5),tuple(focus),100,(1200,900))];out=[]
for name,pos,target,lens,size in shots:
 cam.location=pos;aim(cam,target);cam.data.lens=lens;scene.render.resolution_x,scene.render.resolution_y=size;scene.render.image_settings.file_format='PNG';scene.render.filepath=str(OUT/(name+'.png'));bpy.ops.render.render(write_still=True);out.append(dict(file=name+'.png',camera=pos,target=target,lens=lens,resolution=size,camera_target_distance_m=(Vector(pos)-Vector(target)).length))
(R/'checks/render_metadata.json').write_text(json.dumps(dict(model_sha256=hashlib.sha256((OUT/'piton.glb').read_bytes()).hexdigest(),source='Final delivered GLB imported into an empty Blender scene',renderer=bpy.app.version_string+' Cycles',samples=24,shots=out,game_screenshot=False),indent=2), encoding='utf-8');print('PITON_RENDERS_READY')
