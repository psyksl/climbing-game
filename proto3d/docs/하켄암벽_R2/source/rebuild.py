"""Rebuild in a fresh folder. No changes to the supplied game repository."""
import argparse,subprocess,shutil,sys
from pathlib import Path
p=argparse.ArgumentParser();p.add_argument('--out',type=Path,required=True);p.add_argument('--blender',default='blender');p.add_argument('--render',action='store_true');p.add_argument('--diagram',action='store_true');a=p.parse_args();src=Path(__file__).resolve().parent;base=src.parent;r=a.out.resolve()
if r.exists() and any(r.iterdir()):raise SystemExit('Use a new empty --out directory.')
r.mkdir(parents=True,exist_ok=True)
for n in ['piton','checks']:(r/n).mkdir(exist_ok=True)
for n in ['reference','textures']:shutil.copytree(base/n,r/n,dirs_exist_ok=True)
def run(cmd):subprocess.run([str(x) for x in cmd],check=True)
run([sys.executable,src/'build_geometry.py',r])
run([a.blender,'-b','-t','4','--python-exit-code','1','--python',src/'build_scene.py','--',r])
run(['node',src/'validate_piton.mjs',r])
run([a.blender,'-b',r/'Granite_Piton_Crag_R2.blend','-t','2','--python-exit-code','1','--python',src/'finalize_native.py','--',r])
if a.render:
 run([a.blender,'-b','-t','4','--python-exit-code','1','--python',src/'render_asset.py','--',r])
 run([a.blender,'-b','-t','4','--python-exit-code','1','--python',src/'project_routes.py','--',r])
 run([sys.executable,src/'annotate_routes.py',r])
if a.diagram:run([sys.executable,src/'plot_sections.py',r])
print('R2_ASSET_REBUILT:',r)
