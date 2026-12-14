"""Embed final external route metadata and validation after game-function measurement."""
import bpy,sys
from pathlib import Path
R=Path(sys.argv[sys.argv.index('--')+1]).resolve()
for name,file in [('piton/piton.json',R/'piton/piton.json'),('piton/validation.json',R/'piton/validation.json'),('source/build_geometry.py',Path(__file__).resolve().parent/'build_geometry.py')]:
 text=bpy.data.texts.get(name) or bpy.data.texts.new(name);text.clear();text.write(file.read_text(encoding='utf-8'))
bpy.ops.wm.save_as_mainfile(filepath=str(R/'Granite_Piton_Crag_R2.blend'));print('FINAL_R2_METADATA_EMBEDDED')
