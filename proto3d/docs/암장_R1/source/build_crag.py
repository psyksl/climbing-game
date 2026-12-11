"""Rebuild assets in a fresh folder using Python+numpy+Pillow, Blender 4.3+, Node 22+."""
import argparse,subprocess,sys,shutil
from pathlib import Path
p=argparse.ArgumentParser();p.add_argument('--out',type=Path);p.add_argument('--blender',default='blender');p.add_argument('--render',action='store_true');args=p.parse_args()
HERE=Path(__file__).resolve().parent;PACKAGE=HERE.parent;OUT=(args.out or PACKAGE/'rebuild').resolve()
if OUT.exists():p.error('--out must be a new folder, to keep prior assets intact')
OUT.mkdir(parents=True);(OUT/'checks').mkdir();(OUT/'shots').mkdir();shutil.copytree(PACKAGE/'reference',OUT/'reference')
def run(cmd):subprocess.run([str(x) for x in cmd],check=True)
run([sys.executable,HERE/'make_crag.py',OUT]);run([args.blender,'-b','-t','4','--python-exit-code','1','--python',HERE/'export_crag.py','--',OUT]);run(['node',HERE/'validate_crag.mjs',OUT])
if args.render:run([args.blender,'-b','-t','4','--python-exit-code','1','--python',HERE/'render_crag.py','--',OUT])
print('Rebuilt:',OUT/'crag')
