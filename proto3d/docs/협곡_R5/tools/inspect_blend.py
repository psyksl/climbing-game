import bpy,json,sys,hashlib
from pathlib import Path
R=Path(sys.argv[sys.argv.index('--')+1]).resolve();rock=bpy.data.objects['GraniteCrag'];a=rock.data.color_attributes['ArtTint'];assert all(abs(x.color[3]-1)<1e-5 and all(0<=c<=1 for c in x.color) for x in a.data)
images=[im for im in bpy.data.images if im.source=='FILE' and im.users>0];assert images and all(im.packed_file for im in images)
assert bpy.context.scene.camera and bpy.context.scene.camera.type=='CAMERA'
report=dict(project_sha256=hashlib.sha256((R/'Wild_Gorge_R5.blend').read_bytes()).hexdigest(),blender_version=bpy.app.version_string,main_rock_vertex_paint_valid=True,all_used_file_images_packed=True,images=[im.name for im in images],collections=[c.name for c in bpy.data.collections],active_camera=bpy.context.scene.camera.name,project_opens=True)
(R/'checks/native_project_validation.json').write_text(json.dumps(report,ensure_ascii=False,indent=2));print('NATIVE_PROJECT_VALIDATED',len(images))
