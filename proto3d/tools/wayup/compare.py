# 사람(영상 22편의 추정)과 게임(봇 재생 세 코스)의 자세 수치를 같은 조건으로 맞댄다. 조건: 발이 하나라도 홀드를 디디고, 바닥을 디딘 발은 없는 때
import json, sys, numpy as np
HU = [json.loads(l) for l in open(sys.argv[1])]; GA = [json.loads(l) for l in open(sys.argv[2])]
LEG_H, LEG_G = 0.491, (0.400 + 0.429) / 1.83
def ok_h(r): return r['m'].get('n_foot', 0) >= 1 and '0' not in [r['con'].get('lf'), r['con'].get('rf')]
def ok_g(r): return r['m'].get('n_foot', 0) >= 1 and r['m'].get('floor', 0) == 0
H = [r for r in HU if ok_h(r)]; G = [r for r in GA if ok_g(r)]
print(f'사람: 프레임 {len(HU)} 가운데 조건에 맞는 것 {len(H)}({len(set(r["v"] for r in H))}편) · 게임: 표본 {len(GA)} 가운데 {len(G)}({len(set(r["v"] for r in G))}코스)')
P = (10, 25, 50, 75, 90)
def vals(R, k, cond=None, both=False, scale=1.0):
    out = []
    for r in R:
        for s in (('l_', 'r_') if both else ('',)):
            if s + k in r['m'] and (cond is None or cond(r, s)): out.append(scale * r['m'][s + k])
    return np.array(out, float)
def row(nm, k, cond=None, both=False, sh=1.0, sg=None, fmt='.0f'):
    a = vals(H, k, cond, both, sh); b = vals(G, k, cond, both, sg if sg is not None else sh)
    f = lambda x: ' / '.join(format(np.percentile(x, q), fmt) for q in P) if len(x) > 20 else '(표본 적음)'
    print(f'| {nm} | {f(a)} | {f(b)} | {len(a)} · {len(b)} |')
planted = lambda r, s: r['m'].get(s + 'planted', 0) == 1; free = lambda r, s: r['m'].get(s + 'planted', 0) == 0
print('\n| 수치 (10 / 25 / 50 / 75 / 90 백분위) | 사람 | 게임 | 표본 수 |\n|---|---|---|---|')
row('디딘 다리의 무릎 각(°, 180 = 다 폄)', 'knee', planted, True)
row('디딘 다리의 펴짐(고관절–발목 ÷ 다리 길이, %)', 'leg_ext', planted, True, 100)
row('디딘 다리의 넓적다리 각(°, −90 = 곧게 아래 · 0 = 수평 · + = 무릎이 골반 위)', 'thigh_up', planted, True)
row('디딘 다리의 무릎이 옆(바깥)으로 나간 정도(넓적다리 길이의 %)', 'knee_side', planted, True, 100)
row('디딘 다리의 무릎이 골반보다 벽 쪽으로(넓적다리 길이의 %, − = 벽 쪽)', 'knee_wall', planted, True, 100)
row('고관절이 디딘 발목보다 위(다리 길이의 %)', 'hip_over_foot', planted, True, 100 / LEG_H, 100 / LEG_G)
row('디딘 발이 골반 가운데에서 바깥 옆으로(키의 %)', 'foot_side', planted, True, 100)
row('떠 있는 다리의 무릎 각(°)', 'knee', free, True)
row('떠 있는 다리의 발이 골반에서 바깥 옆으로(키의 %)', 'foot_side', free, True, 100)
row('골반이 벽에서 떨어진 거리(cm ÷ 키 × 175 — **대략**)', 'hip_out', None, False, 1, 1)
row('골반이 손발 접점보다 벽에서 더 먼 정도(cm — **대략**)', 'hip_out_rel')
row('어깨가 벽에서 떨어진 거리(cm — **대략**)', 'sh_out')
row('몸통의 옆 기울기(°, 절댓값)', 'trunk_side', None, False, 1)
row('골반이 가장 높은 손보다 아래(키의 %)', 'hip_below_tophand', None, False, 100)
row('어깨가 가장 높은 손보다 아래(키의 %)', 'sh_below_tophand', None, False, 100)
row('골반이 가장 낮은 발(접점)보다 위(키의 %)', 'hip_over_lowfoot', None, False, 100)
row('골반이 가장 높은 발(접점)보다 위(키의 %)', 'hip_over_topfoot', None, False, 100)
row('두 발의 가로 벌림(키의 %)', 'foot_spread', None, False, 100)
row('두 발의 높이 차(키의 %)', 'foot_dy', None, False, 100)
row('두 발 사이에서 골반의 자리(0 = 왼발 위 · 1 = 오른발 위)', 'hip_between_feet', None, False, 1, None, '.2f')
row('한 발만 디딜 때 골반이 그 발에서 옆으로(키의 %)', 'hip_off_foot', None, False, 100)
row('잡은 팔의 펴짐(어깨–손목 ÷ 팔 길이, %)', 'arm_ext', None, True, 100)
row('잡은 손이 어깨보다 위(키의 %)', 'hand_over_sh', None, True, 100)
row('잡은 손이 어깨에서 바깥 옆으로(키의 %)', 'hand_side', None, True, 100)
def share(R, f): return 100 * np.mean([f(r) for r in R])
print('\n| 몫(%) | 사람 | 게임 |\n|---|---|---|')
def both_legs(R, f): a = [f(r['m'], s) for r in R for s in ('l_', 'r_') if s + 'knee' in r['m'] and r['m'].get(s + 'planted') == 1]; return 100 * np.mean(a)
for nm, f in [('디딘 다리의 넓적다리가 수평에서 30° 안(높은 발)', lambda m, s: m[s + 'thigh_up'] > -30), ('디딘 다리의 넓적다리가 수평보다 위', lambda m, s: m[s + 'thigh_up'] > 0), ('디딘 다리의 무릎 각 90° 아래(깊이 접음)', lambda m, s: m[s + 'knee'] < 90), ('디딘 다리의 무릎 각 160° 위(거의 폄)', lambda m, s: m[s + 'knee'] > 160), ('디딘 다리의 무릎이 바깥으로 넓적다리의 50% 넘게', lambda m, s: m[s + 'knee_side'] > 0.5), ('디딘 다리의 무릎이 안쪽으로(바깥 < 0)', lambda m, s: m[s + 'knee_side'] < 0)]:
    print(f'| {nm} | {both_legs(H, f):.0f} | {both_legs(G, f):.0f} |')
for nm, f in [('잡은 팔이 90% 넘게 펴짐', lambda m, s: m[s + 'arm_ext'] > 0.9), ('잡은 팔이 60% 아래(깊이 굽힘)', lambda m, s: m[s + 'arm_ext'] < 0.6), ('잡은 손이 어깨보다 아래', lambda m, s: m[s + 'hand_over_sh'] < 0)]:
    g = lambda R: 100 * np.mean([f(r['m'], s) for r in R for s in ('l_', 'r_') if s + 'arm_ext' in r['m']]); print(f'| {nm} | {g(H):.0f} | {g(G):.0f} |')
print('\n| 붙어 있는 손·발의 수(시간의 몫 %, 벽에 붙은 모든 표본) | 사람 | 게임 |\n|---|---|---|')
def cnt_h(r): c = r['con']; return (sum(1 for k in ('lh', 'rh') if k in c), sum(1 for k in ('lf', 'rf') if k in c))
def cnt_g(r): c = r['con']; return (sum(1 for k in ('lh', 'rh') if c.get(k, '~') != '~'), sum(1 for k in ('lf', 'rf') if c.get(k, '~') != '~'))
HH = [r for r in HU if '0' not in [r['con'].get('lf'), r['con'].get('rf')]]; GG = [r for r in GA if r['m'].get('floor', 0) == 0]
for nh in (2, 1, 0):
    for nf in (2, 1, 0): print(f'| 손 {nh} · 발 {nf} | {100 * np.mean([cnt_h(r) == (nh, nf) for r in HH]):.0f} | {100 * np.mean([cnt_g(r) == (nh, nf) for r in GG]):.0f} |')
