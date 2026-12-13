"""Reproduce the surgical R5 revision in an empty output folder."""
import argparse,subprocess,shutil,sys
from pathlib import Path
p=argparse.ArgumentParser();p.add_argument('--out',type=Path,required=True);p.add_argument('--blender',default='blender');p.add_argument('--render',action='store_true');a=p.parse_args();src=Path(__file__).resolve().parent;base=src.parent;r=a.out.resolve()
if r.exists() and any(r.iterdir()):raise SystemExit('Use a new empty output directory.')
r.mkdir(parents=True,exist_ok=True)
for n in ['crag','checks','shots']:(r/n).mkdir(exist_ok=True)
for n in ['baseline','reference','textures']:shutil.copytree(base/n,r/n,dirs_exist_ok=True)
shutil.copy2(base/'Geology_Source_R4.blend',r/'Geology_Source_R4.blend')
def run(cmd):subprocess.run([str(v) for v in cmd],check=True)
run([sys.executable,src/'patch_geometry.py',r]);run([a.blender,'-b','-t','4','--python-exit-code','1','--python',src/'build_art_scene.py','--',r]);run(['node',src/'validate_r5.mjs',r])
if a.render:run([a.blender,'-b','-t','4','--python-exit-code','1','--python',src/'render_r5.py','--',r])
print('R5 regenerated:',r)
