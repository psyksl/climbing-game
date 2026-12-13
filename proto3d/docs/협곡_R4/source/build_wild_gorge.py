"""Rebuild R4 from source and supplied original texture. Python3 + Blender4.3 + Node20+."""
import argparse,subprocess,shutil,json,sys
from pathlib import Path
P=argparse.ArgumentParser();P.add_argument('--out',type=Path,required=True);P.add_argument('--blender',default='blender');P.add_argument('--render',action='store_true');A=P.parse_args();SRC=Path(__file__).resolve().parent;BASE=SRC.parent;R=A.out.resolve()
if R.exists() and any(R.iterdir()):raise SystemExit('Specify an empty --out folder; existing files are not overwritten.')
R.mkdir(parents=True,exist_ok=True)
for name in ['crag','checks','shots']: (R/name).mkdir(exist_ok=True)
for name in ['textures','reference']:shutil.copytree(BASE/name,R/name,dirs_exist_ok=True)
def run(cmd):subprocess.run([str(x) for x in cmd],check=True)
for name in ['build_geology.py','build_art_scene.py']:run([A.blender,'-b','-t','4','--python-exit-code','1','--python',SRC/name,'--',R])
run(['node',SRC/'validate_crag.mjs',R])
if A.render:run([A.blender,'-b','-t','4','--python-exit-code','1','--python',SRC/'render_art_scene.py','--',R])
print('R4 rebuilt:',R)
