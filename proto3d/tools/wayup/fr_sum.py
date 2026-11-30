import json, sys, collections
# 사용: python3 fr_sum.py <결과 폴더> <이름…>  (결과 파일 = <폴더>/fr_<이름>_<코스>.json)
SP = sys.argv[1]; B = [(5, 15), (15, 25), (25, 35), (35, 48)]
for tag in sys.argv[2:]:
    rows = []
    for c in ('green', 'purple', 'yellow'):
        try: rows += json.load(open(f'{SP}/fr_{tag}_{c}.json'))
        except FileNotFoundError: pass
    if not rows: continue
    print(f'[{tag}] 표본 {len(rows)} · 디딤 {sum(r["got"] for r in rows)} · ' + ' · '.join(f'{a}~{b}%: {sum(r["got"] for r in rows if a <= r["rise"]*100 < b)}/{sum(1 for r in rows if a <= r["rise"]*100 < b)}' for a, b in B) + f' · 떨어짐 {sum(r["fell"] for r in rows)} · 다른 손발 잃음 {sum(1 for r in rows if r["lost"])} · 몸 쓰기가 나선 것 {sum(r["used"] for r in rows)}')
    for a, b in B:
        c = collections.Counter(r['why'].split('(')[0] or ('디딤' if r['got'] else '까닭 없음') for r in rows if a <= r['rise']*100 < b and not r['got'])
        print(f'    {a}~{b}% 거부 까닭:', dict(c))
