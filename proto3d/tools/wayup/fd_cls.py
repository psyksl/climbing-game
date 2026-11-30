import json, sys, collections
rows = []
for f in sys.argv[1:]: rows += json.load(open(f))
def cls(r):
    d = r.get('dbg')
    if not d: return '기록 없음'
    if d['out'] < -0.15: return '엇갈림(몸 건너편 15cm 넘게)'
    if d['dist'] < 0.30: return '고관절 바로 옆(30cm 안)'
    if d['dy'] > 0.0: return '고관절보다 위'
    return '보통'
def comp(d):
    P, Y = d['P'], d['Y']; c = {'골반틀 ' + k: P[k] for k in ('hip', 'line', 'shin', 'tw')}; c.update({'곧은틀 ' + k: Y[k] - 12 for k in ('hip', 'line', 'shin', 'tw')}); return max(c, key=c.get)
B = [(5, 15), (15, 25), (25, 35), (35, 48)]
print('표본', len(rows), '디딤', sum(r['got'] for r in rows))
for c in ['보통', '고관절보다 위', '고관절 바로 옆(30cm 안)', '엇갈림(몸 건너편 15cm 넘게)', '기록 없음']:
    L = [r for r in rows if cls(r) == c]
    if not L: continue
    print(f'  {c}: {sum(r["got"] for r in L)}/{len(L)} · ' + ' · '.join(f'{a}~{b}%: {sum(r["got"] for r in L if a <= r["rise"]*100 < b)}/{sum(1 for r in L if a <= r["rise"]*100 < b)}' for a, b in B))
    rej = [r for r in L if not r['got']]
    print('      거부 까닭:', dict(collections.Counter(r['why'].split('(')[0] or '까닭 없음' for r in rej)), '· 넘은 항:', dict(collections.Counter(comp(r['dbg']) for r in rej if r.get('dbg') and '올라가지' in r['why'])))
L = [r for r in rows if cls(r) == '보통']
print('보통 표본의 앞뒤(발목 − 고관절, 벽 쪽 +) cm: 디딤', sorted(round(r['dbg']['fwd']*100) for r in L if r['got']), '거부', sorted(round(r['dbg']['fwd']*100) for r in L if not r['got']))
print('보통 표본: 고관절이 다른 발보다 위(cm)', sorted(round(r['rise']*183 - r['dbg']['dy']*100) for r in L))
