# 주석만으로: 영상마다 프레임별 네 손발의 자리(벽 cm) → 자세의 수치(키로 나눈 값). 스크립트 계산 — 자세 추정 없음
import sys, os, json; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ann_load import *
root, out = sys.argv[1], sys.argv[2]; HT = heights(root); LIMBS = ['lh', 'rh', 'lf', 'rf']
def pid(p): return int(''.join(c for c in p if c.isdigit()))
def pct(a, qs=(10, 25, 50, 75, 90)): a = np.array(a, float); return ' / '.join(f'{np.percentile(a, q):.0f}' for q in qs) if len(a) else '-'
ALL = dict(frames=[], foot_ev=[], hand_ev=[]); per = []
for p, route, d in videos(root):
    hs = holds(d, route); us = usage(d, route); h = HT[pid(p)]; a0 = min(u['a'] for u in us); b0 = max(u['b'] for u in us)
    def pos(limb, hid):
        if hid in ('w', 'x'): return None
        k = hs[int(hid)]
        if int(hid) == 0: return (None, k['top'])
        return (k['cx'], k['top'] if limb[1] == 'f' else k['cy'])
    # 프레임별 상태
    st = {l: [None] * (b0 + 1) for l in LIMBS}; kind = {l: [''] * (b0 + 1) for l in LIMBS}
    for u in us:
        for f in range(u['a'], u['b'] + 1): st[u['limb']][f] = pos(u['limb'], u['hold']); kind[u['limb']][f] = u['hold']
    nfr = 0
    for f in range(a0, b0 + 1):
        H2 = [st[l][f] for l in ('lh', 'rh')]; F2 = [st[l][f] for l in ('lf', 'rf')]; kh = [kind[l][f] for l in ('lh', 'rh')]; kf = [kind[l][f] for l in ('lf', 'rf')]
        nh = sum(1 for k in kh if k); nf = sum(1 for k in kf if k); nfr += 1
        rec = dict(v=f'{p}_{route}', h=h, nh=nh, nf=nf, wall=sum(1 for k in kf if k == 'w'))
        hy = [q[1] for q in H2 if q]; fy = [q[1] for q in F2 if q and q[0] is not None]
        if len(hy) == 2 and H2[0][0] is not None and H2[1][0] is not None: rec.update(hdx=(H2[1][0] - H2[0][0]) / h, hdy=abs(H2[1][1] - H2[0][1]) / h)
        if len(fy) == 2: rec.update(fdx=(F2[1][0] - F2[0][0]) / h, fdy=abs(F2[1][1] - F2[0][1]) / h)
        if hy and fy: rec.update(stretch=(max(hy) - min(fy)) / h, compact=(min(hy) - max(fy)) / h)
        ALL['frames'].append(rec)
    # 사건: 발을 홀드에 올림 / 손이 홀드를 잡음
    for u in us:
        q = pos(u['limb'], u['hold'])
        if not q or q[0] is None or u['a'] <= a0: continue
        f = u['a']; other = ('l' if u['limb'][0] == 'r' else 'r') + u['limb'][1]; o = st[other][f]; ok = kind[other][f]
        hands = [st[l][f] for l in ('lh', 'rh') if st[l][f] and l != u['limb']]; feet = [st[l][f] for l in ('lf', 'rf') if st[l][f] and l != u['limb']]
        ev = dict(v=f'{p}_{route}', h=h, limb=u['limb'], hold=u['hold'], f=f, dur=(u['b'] - u['a'] + 1) / 25, other=ok)
        if o: ev.update(dy=(q[1] - o[1]) / h, dx=((q[0] - o[0]) / h if o[0] is not None else None))
        if u['limb'][1] == 'f':
            if hands: ev.update(below_low_hand=(min(x[1] for x in hands) - q[1]) / h, below_top_hand=(max(x[1] for x in hands) - q[1]) / h, nh=len(hands))
            ALL['foot_ev'].append(ev)
        else:
            if feet: ev.update(above_top_foot=(q[1] - max(x[1] for x in feet)) / h, above_low_foot=(q[1] - min(x[1] for x in feet)) / h, nf=len(feet))
            ALL['hand_ev'].append(ev)
    per.append((p, route, h, nfr / 25, len(us)))
json.dump(ALL, open(os.path.join(out, 'ann_stats.json'), 'w'))
F = ALL['frames']; N = len(F); print(f'영상 {len(per)} · 프레임 {N}({N / 25:.0f}초) · 발 올림 사건 {len(ALL["foot_ev"])} · 손 잡음 사건 {len(ALL["hand_ev"])}')
print('\n[1] 붙어 있는 손·발의 수(시간의 몫 %)'); 
for nh in (2, 1, 0):
    print('  손', nh, '·', ' '.join(f'발 {nf}: {100 * sum(1 for r in F if r["nh"] == nh and r["nf"] == nf) / N:.1f}' for nf in (2, 1, 0)))
print(f'  벽면을 디딘 발이 있는 시간 {100 * sum(1 for r in F if r["wall"]) / N:.1f}%')
print('\n[2] 자세의 크기(키에 대한 %, 10/25/50/75/90 백분위)')
for k, nm in [('stretch', '가장 높은 손 − 가장 낮은 발(몸의 펴짐)'), ('compact', '가장 낮은 손 − 가장 높은 발(음수 = 발이 손보다 위)'), ('hdy', '두 손의 높이 차'), ('fdy', '두 발의 높이 차')]:
    print(f'  {nm}: {pct([100 * r[k] for r in F if k in r])}  (프레임 {sum(1 for r in F if k in r)})')
print(f'  두 손의 가로 벌림(오른손 − 왼손): {pct([100 * r["hdx"] for r in F if "hdx" in r])} · 엇갈린(왼손이 오른쪽) 시간 {100 * sum(1 for r in F if r.get("hdx", 1) < -0.03) / max(1, sum(1 for r in F if "hdx" in r)):.1f}%')
print(f'  두 발의 가로 벌림(오른발 − 왼발): {pct([100 * r["fdx"] for r in F if "fdx" in r])} · 엇갈린 시간 {100 * sum(1 for r in F if r.get("fdx", 1) < -0.03) / max(1, sum(1 for r in F if "fdx" in r)):.1f}%')
E = ALL['foot_ev']; print(f'\n[3] 발을 홀드에 올리는 순간({len(E)}번, 키에 대한 %)')
d = [100 * e['dy'] for e in E if e.get('dy') is not None and e['other'] not in ('', 'w', 'x')]; print(f'  다른 발(홀드를 디딘)보다 얼마나 위: {pct(d)} (n={len(d)}) · 키의 30% 넘게 {sum(1 for x in d if x > 30)} · 40% 넘게 {sum(1 for x in d if x > 40)}')
d = [100 * abs(e['dx']) for e in E if e.get('dx') is not None]; print(f'  다른 발에서 옆으로: {pct(d)} (n={len(d)})')
d = [100 * e['below_low_hand'] for e in E if 'below_low_hand' in e]; print(f'  가장 낮은 손보다 얼마나 아래: {pct(d)} (n={len(d)}) · 손보다 위에 디딘 것 {sum(1 for x in d if x < 0)}')
d = [100 * e['below_top_hand'] for e in E if 'below_top_hand' in e]; print(f'  가장 높은 손보다 얼마나 아래: {pct(d)} · 키의 50% 안쪽(웅크림) {sum(1 for x in d if x < 50)} / {len(d)}')
print(f'  그때 다른 발의 상태: ' + ' · '.join(f'{nm} {sum(1 for e in E if c(e["other"]))}' for nm, c in [('홀드', lambda o: o not in ('', 'w', 'x', '0')), ('바닥판(0)', lambda o: o == '0'), ('벽면', lambda o: o == 'w'), ('떠 있음', lambda o: o == '')]))
print(f'  디딘 채 머문 시간(초): {pct([e["dur"] for e in E], (10, 25, 50, 75, 90))}')
E = ALL['hand_ev']; print(f'\n[4] 손이 홀드를 잡는 순간({len(E)}번, 키에 대한 %)')
d = [100 * e['dy'] for e in E if e.get('dy') is not None]; print(f'  다른 손보다 얼마나 위: {pct(d)} (n={len(d)})')
d = [100 * e['above_top_foot'] for e in E if 'above_top_foot' in e]; print(f'  가장 높은 발보다 얼마나 위: {pct(d)} (n={len(d)})')
d = [100 * e['above_low_foot'] for e in E if 'above_low_foot' in e]; print(f'  가장 낮은 발보다 얼마나 위(뻗은 길이): {pct(d)} · 키의 100% 넘게 {sum(1 for x in d if x > 100)} / {len(d)}')
print(f'  잡는 순간 붙어 있던 발의 수: ' + ' · '.join(f'{n}개 {sum(1 for e in E if e.get("nf", 0) == n)}' for n in (2, 1, 0)))
print(f'  잡은 채 머문 시간(초): {pct([e["dur"] for e in E])}')
print('\n[영상별] ' + ' · '.join(f'{p}_{r[0]} {t:.0f}초' for p, r, h, t, n in per))
