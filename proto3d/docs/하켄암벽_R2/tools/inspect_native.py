import bpy,json,sys,hashlib
from pathlib import Path
r=Path(sys.argv[sys.argv.index('--')+1]).resolve();rock=bpy.data.objects['PitonCrag'];a=rock.data.color_attributes['ArtTint'];assert all(abs(v.color[3]-1)<1e-6 and all(0<=x<=1 for x in v.color) for v in a.data)
images=[im for im in bpy.data.images if im.source=='FILE' and im.users>0];assert len(images)==6 and all(im.packed_file for im in images)
(r/'checks/native_project.json').write_text(json.dumps(dict(project_sha256=hashlib.sha256((r/'Granite_Piton_Crag_R2.blend').read_bytes()).hexdigest(),project_opens=True,all_used_images_packed=True,images=[im.name for im in images],main_vertex_colors_valid=True,collections=[c.name for c in bpy.data.collections],blender=bpy.app.version_string),indent=2), encoding='utf-8');print('PITON_NATIVE_VALIDATED')
