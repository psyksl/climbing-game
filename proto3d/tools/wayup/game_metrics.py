# 게임 표본(game_pose.mjs의 jsonl) → 같은 자세 수치(metrics.py). 사용: game_metrics.py <out.jsonl> <in.jsonl…>
import sys, os, json; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from metrics import metrics; import numpy as np
H_GAME = float(os.environ.get('H_GAME', '183'))
out = open(sys.argv[1], 'w'); n = 0
for fn in sys.argv[2:]:
    head = None
    for line in open(fn):
        r = json.loads(line)
        if 'head' in r: head = r['head']; d = head['dim']; seg = dict(thigh=100 * d['thigh'] / H_GAME, shin=100 * d['shin'] / H_GAME, upper=100 * d['upper'] / H_GAME, fore=100 * d['fore'] / H_GAME); continue
        con = {k: v for k, v in r['con'].items() if v not in ('~', '0', '?')}; HP = {k: r['hold'][k] for k in con if k in r['hold']}
        m = metrics(r['J'], HP, H_GAME, seg); m['wout'] = r.get('wout', 0); m['floor'] = float(sum(1 for v in r['con'].values() if v == '0'))
        out.write(json.dumps(dict(v=os.path.basename(fn)[:-6], f=r['t'], h=H_GAME, con=r['con'], m=m, J=r['J']), ensure_ascii=False) + '\n'); n += 1
print('게임 표본', n)
