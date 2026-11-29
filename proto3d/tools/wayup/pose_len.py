# 자세 추정 결과에서 화면에 보이는 뼈 길이(벽면에 놓았다고 보고 cm로)의 분포 → 몸 치수와 축척 확인. 깊이 보정: 관절이 벽에서 z0만큼 떨어져 있다고 보고 그 평면과 광선의 만남
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pose_lib import *; from cam_check import solve_cam
root, pdir = sys.argv[1], sys.argv[2]; HT = heights(root)
def pid(p): return int(''.join(c for c in p if c.isdigit()))
def lift(c, px, py, z_cm):
    d = c['R'].T @ np.array([(px - c['cx']) / c['f'], (py - c['cy']) / c['f'], 1.0]); C = c['C'] * UNIT_CM; s = (z_cm - C[2]) / d[2]; return C + s * d
rows = []
for p, route, d in videos(root):
    fn = os.path.join(pdir, f'{p}_{route}.npz')
    if not os.path.exists(fn): continue
    z = np.load(fn); c = solve_cam(d, route); h = HT[pid(p)]; P = z['px']; out = {}
    for nm, a, b, z0 in [('정강이', 'kn', 'an', 20), ('넓적다리', 'hip', 'kn', 30), ('위팔', 'sh', 'el', 22), ('아래팔', 'el', 'wr', 12)]:
        L = []
        for s in 'lr':
            ia, ib = IDX[s + a], IDX[s + b]; ok = (P[:, ia, 3] > 0.7) & (P[:, ib, 3] > 0.7)
            for q in P[ok]: L.append(np.linalg.norm((lift(c, q[ia, 0], q[ia, 1], z0) - lift(c, q[ib, 0], q[ib, 1], z0))[:2]))
        out[nm] = (np.percentile(L, [50, 90, 97]) / h if len(L) > 30 else [np.nan] * 3, len(L))
    for nm, a, b, z0 in [('어깨 폭', 'lsh', 'rsh', 25), ('골반 폭', 'lhip', 'rhip', 30)]:
        L = [np.linalg.norm((lift(c, q[IDX[a], 0], q[IDX[a], 1], z0) - lift(c, q[IDX[b], 0], q[IDX[b], 1], z0))[:2]) for q in P]; out[nm] = (np.percentile(L, [50, 90, 97]) / h, len(L))
    L = [np.linalg.norm(((lift(c, *q[IDX['lsh'], :2], 25) + lift(c, *q[IDX['rsh'], :2], 25)) / 2 - (lift(c, *q[IDX['lhip'], :2], 30) + lift(c, *q[IDX['rhip'], :2], 30)) / 2)[:2]) for q in P]; out['몸통'] = (np.percentile(L, [50, 90, 97]) / h, len(L))
    rows.append((p, route, h, out)); print(f'{p}_{route}(키 {h:.0f}): ' + ' · '.join(f'{k} {100 * v[0][1]:.1f}/{100 * v[0][2]:.1f}' for k, v in out.items()))
print('\n90번째 백분위의 평균(키에 대한 %) — 사람 몸의 표준 비율(Drillis·Contini): 정강이 24.6 · 넓적다리 24.5 · 위팔 18.6 · 아래팔 14.6 · 어깨(관절 사이) 약 20~23 · 골반(고관절 사이) 약 10~11 · 몸통(어깨–고관절) 28.8')
for k in rows[0][3]: print(f'  {k}: 90번째 {100 * np.nanmean([r[3][k][0][1] for r in rows]):.1f} · 97번째 {100 * np.nanmean([r[3][k][0][2] for r in rows]):.1f} · 가운데 {100 * np.nanmean([r[3][k][0][0] for r in rows]):.1f}')
