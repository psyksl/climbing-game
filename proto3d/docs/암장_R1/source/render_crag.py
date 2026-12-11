"""Render the exact delivered visible GLB, not a separate concept illustration."""
import bpy,json,sys,hashlib
from pathlib import Path
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view
ROOT=Path(sys.argv[sys.argv.index('--')+1]).resolve();OUT=ROOT/'shots';OUT.mkdir(exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True);bpy.ops.import_scene.gltf(filepath=str(ROOT/'crag/crag.glb'));s=bpy.context.scene
s.render.engine='CYCLES';s.cycles.samples=24;s.cycles.use_denoising=False;s.render.resolution_x=1500;s.render.resolution_y=1100;s.render.resolution_percentage=100;s.render.threads_mode='FIXED';s.render.threads=4
s.world=bpy.data.worlds.new('Sky');s.world.use_nodes=True;s.world.node_tree.nodes['Background'].inputs['Color'].default_value=(.67,.75,.82,1);s.world.node_tree.nodes['Background'].inputs['Strength'].default_value=.6
s.view_settings.view_transform='AgX';s.view_settings.look='AgX - Medium High Contrast'
def aim(ob,p):ob.rotation_euler=(Vector(p)-ob.location).to_track_quat('-Z','Y').to_euler()
for name,kind,pos,power,col in [('Sun','SUN',(-18,-20,25),2.7,(1.,.94,.84)),('Fill','AREA',(9,-10,17),1300,(.75,.85,1.))]:
    d=bpy.data.lights.new(name,kind);o=bpy.data.objects.new(name,d);s.collection.objects.link(o);o.location=pos;aim(o,(0,0,6));d.energy=power;d.color=col
    if kind=='SUN':d.angle=.08
    else:d.size=12
bpy.ops.object.camera_add();cam=bpy.context.object;s.camera=cam;cam.data.type='ORTHO'
J=json.loads((ROOT/'crag/crag.json').read_text());shots=[]
for name,pos,at,scale in [('crag_front',(0,-40,10.5),(0,1.3,6.4),24.8),('crag_side',(27,-17,15),(0,1.5,6.5),25.5),('crag_detail',(-5,-12,9),(-5.8,.5,6.6),6.2)]:
    cam.location=pos;aim(cam,at);cam.data.ortho_scale=scale;s.render.image_settings.file_format='PNG';s.render.filepath=str(OUT/(name+'.png'));bpy.ops.render.render(write_still=True)
    coords=[]
    for r in J['routes']:
        pp=[]
        for st in r['stops']:
            q=world_to_camera_view(s,cam,Vector(st['p']));pp.append([q.x*1500,(1-q.y)*1100])
        coords.append({'id':r['id'],'label':r['label'],'points':pp})
    shots.append({'file':name+'.png','camera':list(pos),'at':list(at),'scale':scale,'routes':coords})
(OUT/'render_metadata.json').write_text(json.dumps({'model_sha256':hashlib.sha256((ROOT/'crag/crag.glb').read_bytes()).hexdigest(),'renderer':'Blender Cycles 24 samples','shots':shots},ensure_ascii=False,indent=2))
