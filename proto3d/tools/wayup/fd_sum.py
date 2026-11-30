import json, sys, collections
rows = []
for f in sys.argv[1:]: rows += json.load(open(f))
print('표본', len(rows), '디딤', sum(r['got'] for r in rows), 'dbg 없음', sum(1 for r in rows if not r.get('dbg')))
def comp(d):
    P, Y = d['P'], d['Y']; c = {'골반틀 ' + k: P[k] for k in ('hip', 'line', 'shin', 'tw')}; c.update({'곧은틀 ' + k: Y[k] - 12 for k in ('hip', 'line', 'shin', 'tw')}); k = max(c, key=c.get); return k, c[k]
rej = [r for r in rows if not r['got'] and '올라가지' in r['why'] and r.get('dbg')]
print('고관절 범위 거부', len(rej))
cnt = collections.Counter(comp(r['dbg'])[0] for r in rej); print('가장 크게 넘은 항:', dict(cnt))
print('rise%  i out  fwd  dy   dist kAng | 넘음  항        | 넓적다리 el/az(골반틀) 선 el/az | 곧은틀 넓적 el/az 선 el/az | 무릎 out/fwd/up')
for r in sorted(rows, key=lambda r: r['rise']):
    d = r.get('dbg')
    if not d: print(f"{r['rise']*100:4.0f} {r['i']} dbg 없음 got={r['got']} {r['why'][:30]}"); continue
    k, v = comp(d); P, Y = d['P'], d['Y']
    print(f"{r['rise']*100:4.0f}  {r['i']} {d['out']*100:4.0f} {d['fwd']*100:4.0f} {d['dy']*100:4.0f} {d['dist']*100:4.0f} {d['kAng']:4.0f} | {d['r']:5.1f} {k:10s} | {P['elT']:4.0f}/{P['azT']:4.0f}  {P['elL']:4.0f}/{P['azL']:4.0f} | {Y['elT']:4.0f}/{Y['azT']:4.0f}  {Y['elL']:4.0f}/{Y['azL']:4.0f} | {d['kOut']*100:3.0f}/{d['kFwd']*100:3.0f}/{d['kUp']*100:3.0f} {'O' if r['got'] else 'x'} {r['why'][:14]}")
