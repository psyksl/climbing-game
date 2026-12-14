"""Camera projection metadata for annotations on the reimported GLB front render."""
import bpy,sys,json
from pathlib import Path
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view
R=Path(sys.argv[sys.argv.index('--')+1]).resolve();D=json.loads((R/'piton/piton.json').read_text(encoding='utf-8'));bpy.ops.wm.read_factory_settings(use_empty=True);scene=bpy.context.scene
scene.render.resolution_x=1200;scene.render.resolution_y=1600;scene.render.resolution_percentage=100;bpy.ops.object.camera_add(location=(0,-29,9));cam=bpy.context.object;cam.rotation_euler=(Vector((0,.8,9))-cam.location).to_track_quat('-Z','Y').to_euler();cam.data.lens=38;scene.camera=cam;bpy.context.view_layer.update()
def project(p):
 q=world_to_camera_view(scene,cam,Vector(p));return [q.x*1200,(1-q.y)*1600]
data={r['id']:dict(stops=[dict(id=s['id'],kind=s['contact_kind'],pixel=project(s['p'])) for s in r['stops']],start=project(r['start'])) for r in D['routes']}
data['seams']={s['id']:[project(p) for p in s['points']] for s in D['piton_seams']}
data['rest']=[project([x,.04*8.3+.45*abs(x)+.15,8.3]) for x in [-3.7,0,3.7]]
(R/'checks/front_projection.json').write_text(json.dumps(data,indent=2),encoding='utf-8');print('ROUTES_PROJECTED')
