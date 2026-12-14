"""Build a new Piton Crag asset from source, supplied original textures and fixed references."""
import argparse,subprocess,shutil,sys
from pathlib import Path
p=argparse.ArgumentParser();p.add_argument('--out',type=Path,required=True);p.add_argument('--blender',default='blender');p.add_argument('--render',action='store_true');p.add_argument('--diagram',action='store_true');a=p.parse_args();src=Path(__file__).resolve().parent;base=src.parent;r=a.out.resolve()
if r.exists() and any(r.iterdir()):raise SystemExit('Use a new empty --out directory.')
r.mkdir(parents=True,exist_ok=True)
for n in ['piton','checks','shots']:(r/n).mkdir(exist_ok=True)
for n in ['reference','textures']:shutil.copytree(base/n,r/n,dirs_exist_ok=True)
def run(cmd):subprocess.run([str(x) for x in cmd],check=True)
for name in ['build_geometry.py','build_scene.py']:run([a.blender,'-b','-t','4','--python-exit-code','1','--python',src/name,'--',r])
run(['node',src/'validate_piton.mjs',r])
if a.render:run([a.blender,'-b','-t','4','--python-exit-code','1','--python',src/'render_asset.py','--',r])
if a.diagram:run([sys.executable,src/'plot_sections.py',r])
print('PITON_ASSET_REBUILT:',r)
