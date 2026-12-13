"""Round-trip rendering of the delivered GLB, with native Blender lighting settings.
The images are renders of the actual model, not concept artwork.
"""
import bpy,json,sys,hashlib,math
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree
R=Path(sys.argv[sys.argv.index('--')+1]).resolve();OUT=R/'shots';OUT.mkdir(exist_ok=True)
# Load the delivered GLB into a clean scene. Shader/alpha/export issues show up here.
bpy.ops.wm.read_factory_settings(use_empty=True);bpy.ops.import_scene.gltf(filepath=str(R/'crag/crag.glb'));scene=bpy.context.scene
scene.render.engine='CYCLES';scene.cycles.samples=24;scene.cycles.use_denoising=False;scene.render.threads_mode='FIXED';scene.render.threads=4;scene.render.resolution_x=1560;scene.render.resolution_y=1040;scene.render.resolution_percentage=100
scene.world=bpy.data.worlds.new('Morning Sky');w=scene.world;w.use_nodes=True;w.node_tree.nodes['Background'].inputs['Color'].default_value=(.63,.72,.81,1);w.node_tree.nodes['Background'].inputs['Strength'].default_value=.30;scene.view_settings.view_transform='AgX';scene.view_settings.look='AgX - Medium High Contrast'
def aim(o,p):o.rotation_euler=(Vector(p)-o.location).to_track_quat('-Z','Y').to_euler()
for name,typ,pos,power,col in [('Sun','SUN',(-22,-12,21),3.4,(1.,.82,.60)),('Sky Fill','AREA',(8,-10,22),1400,(.68,.81,1.))]:
 d=bpy.data.lights.new(name,typ);o=bpy.data.objects.new(name,d);scene.collection.objects.link(o);o.location=pos;aim(o,(0,2,6));d.energy=power;d.color=col
 if typ=='SUN':d.angle=.09
 else:d.size=16
scene.view_layers[0].use_pass_mist=True;w.mist_settings.start=26;w.mist_settings.depth=100;w.mist_settings.falloff='LINEAR';scene.use_nodes=True;n=scene.node_tree.nodes;n.clear();rl=n.new('CompositorNodeRLayers');mix=n.new('CompositorNodeMixRGB');mix.blend_type='MIX';mix.inputs[2].default_value=(.42,.51,.46,1);out=n.new('CompositorNodeComposite');scene.node_tree.links.new(rl.outputs['Image'],mix.inputs[1]);fade=n.new('CompositorNodeMath');fade.operation='MULTIPLY';fade.inputs[1].default_value=.35;scene.node_tree.links.new(rl.outputs['Mist'],fade.inputs[0]);scene.node_tree.links.new(fade.outputs[0],mix.inputs[0]);scene.node_tree.links.new(mix.outputs[0],out.inputs[0])
bpy.ops.object.camera_add();cam=bpy.context.object;cam.name='Preview Camera';scene.camera=cam;cam.data.clip_end=250;shots=[]
SHOTS=[('R4_Wild_Gorge_Overview',(23,-32,10),(0,2,7),43),('R4_Player_Approach',(-9,-16,1.8),(-2,1.1,7),27),('R4_Geological_Closeup',(-1.8,-5,7.4),(-.3,1.2,7.7),42)]
chosen=sys.argv[sys.argv.index('--')+2] if len(sys.argv)>sys.argv.index('--')+2 else None
for name,pos,at,lens in SHOTS:
 if chosen and name!=chosen:continue
 cam.location=pos;aim(cam,at);cam.data.lens=lens;scene.render.image_settings.file_format='PNG';scene.render.filepath=str(OUT/(name+'.png'));bpy.ops.render.render(write_still=True);shots.append(dict(file=name+'.png',camera=list(pos),at=list(at),lens=lens))
(OUT/'render_metadata.json').write_text(json.dumps(dict(model_sha256=hashlib.sha256((R/'crag/crag.glb').read_bytes()).hexdigest(),source='Delivered GLB imported into a clean scene',renderer='Blender 4.3.2 Cycles',samples=24,shots=shots,game_lighting_not_measured=True),indent=2));print('R4_PREVIEWS_COMPLETE')
