# 같은 발 자리(골반에 대한 디딘 발의 옆 자리 × 높이)에서의 무릎 방향·무릎 각: 사람 대 게임
import json, sys, numpy as np
LEG_H, LEG_G = 0.491, (0.400 + 0.429) / 1.83
def load(fn, leg, okf):
    out = []
    for l in open(fn):
        r = json.loads(l); m = r['m']
        if not okf(r): continue
        for s in ('l_', 'r_'):
            if m.get(s + 'planted') == 1 and s + 'knee' in m: out.append((100 * m[s + 'foot_side'], 100 * m[s + 'hip_over_foot'] / leg, 100 * m[s + 'knee_side'], m[s + 'knee'], 100 * m[s + 'knee_wall'], m[s + 'thigh_up']))
    return np.array(out)
H = load(sys.argv[1], LEG_H, lambda r: '0' not in [r['con'].get('lf'), r['con'].get('rf')]); G = np.vstack([load(f, LEG_G, lambda r: r['m'].get('floor', 0) == 0) for f in sys.argv[2:]])
XB = [(-99, 3, '발이 골반 바로 아래·안쪽(<3%)'), (3, 12, '조금 옆(3~12%)'), (12, 99, '멀리 옆(>12%)')]; YB = [(85, 999, '낮은 발(고관절이 다리 길이의 85% 넘게 위)'), (60, 85, '중간(60~85%)'), (-99, 60, '높은 발(<60%)')]
print('| 발의 높이 | 발의 옆 자리(키의 %) | 사람: 표본 · 무릎 옆 벌림 25/50/75 · 무릎 각 | 게임: 표본 · 무릎 옆 벌림 25/50/75 · 무릎 각 |\n|---|---|---|---|')
for y0, y1, yn in YB:
    for x0, x1, xn in XB:
        def cell(A):
            a = A[(A[:, 0] >= x0) & (A[:, 0] < x1) & (A[:, 1] >= y0) & (A[:, 1] < y1)]
            return f'{len(a)} · {np.percentile(a[:, 2], 25):.0f} / {np.median(a[:, 2]):.0f} / {np.percentile(a[:, 2], 75):.0f} · {np.median(a[:, 3]):.0f}°' if len(a) >= 25 else f'{len(a)} · (표본 적음)'
        print(f'| {yn} | {xn} | {cell(H)} | {cell(G)} |')
print(f'\n표본 전체: 사람 {len(H)} · 게임 {len(G)}')
for nm, A in (('사람', H), ('게임', G)):
    print(f'{nm}: 디딘 발의 자리 — 옆(키의 %) 10/50/90 = {np.percentile(A[:, 0], 10):.0f}/{np.median(A[:, 0]):.0f}/{np.percentile(A[:, 0], 90):.0f} · 높이(고관절이 발목 위, 다리 길이의 %) 10/50/90 = {np.percentile(A[:, 1], 10):.0f}/{np.median(A[:, 1]):.0f}/{np.percentile(A[:, 1], 90):.0f} · 높은 발(<60%)의 몫 {100 * np.mean(A[:, 1] < 60):.0f}% · 아주 높은 발(<40%) {100 * np.mean(A[:, 1] < 40):.0f}%')
