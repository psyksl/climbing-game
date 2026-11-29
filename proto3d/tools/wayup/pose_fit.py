# 3차원 복원(둘째 방식): 관절마다 "화면의 광선 위 어디인가(벽에서의 거리 z)"만 모르는 값으로 두고, 뼈 길이·팔 닿는 범위·벽·자세 추정의 깊이 순서를 함께 맞춘다(좌표별 격자 탐색을 돌려 가며). **추정값.**
#   고정: 홀드를 잡은 손목(주석의 홀드 자리, 벽에서 Z_WR) · 디딘 발목(자세 추정의 발목 광선 ∩ 벽에서 Z_AN)
import sys, os, json; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pose_lib import *; from cam_check import solve_cam; from metrics import metrics
Z_AN, Z_WR = 13.0, 8.0
SEG = dict(thigh=0.245, shin=0.246, upper=0.186, fore=0.146, pelvis=0.112, trunk=0.290, shw=0.208)
W = dict(shin=1.0, thigh=1.0, pelvis=1.0, trunk=0.5, shw=1.0, arm=2.0, mp=0.12, reg=0.004)
ZR = dict(sh=(12, 70), hip=(12, 65), kn=(5, 80), an=(5, 70)); ZREG = dict(sh=30.0, hip=30.0, kn=28.0, an=18.0)
_E = os.environ
Z_AN = float(_E.get('Z_AN', Z_AN)); 
for _k in ('thigh', 'shin', 'trunk'): SEG[_k] *= float(_E.get('LEN_K', 1))
SEG['trunk'] *= float(_E.get('TRUNK_K', 1)); W['mp'] = float(_E.get('W_MP', W['mp'])); W['reg'] = float(_E.get('W_REG', W['reg']))
for _k in ZREG: ZREG[_k] += float(_E.get('REG_D', 0))
def pid(p): return int(''.join(c for c in p if c.isdigit()))
class Cam:
    def __init__(s, c): s.c = c; s.C = c['C'] * UNIT_CM; s.ax = c['R'][2]
    def dir(s, px, py): return s.c['R'].T @ np.array([(px - s.c['cx']) / s.c['f'], (py - s.c['cy']) / s.c['f'], 1.0])
    def line(s, px, py, zs): d = s.dir(px, py); return s.C[None] + ((np.asarray(zs, float) - s.C[2]) / d[2])[:, None] * d[None]
    def depth(s, P): return (P - s.C) @ s.ax
def fit(cam, q, h, HP, planted, vis=0.5, sweeps=8):
    L = {k: v * h for k, v in SEG.items()}; arm = (SEG['upper'] + SEG['fore']) * h * 1.03; g = lambda n: q[IDX[n]]
    P = {}; fixed = set(); cand = {}
    for s in 'lr':
        if s + 'h' in HP: P[s + 'wr'] = np.array([HP[s + 'h'][0], HP[s + 'h'][1], Z_WR]); fixed.add(s + 'wr')
        for part in ('sh', 'hip'): n = s + part; zs = np.arange(ZR[part][0], ZR[part][1] + 0.5, 1.0); cand[n] = (zs, cam.line(*g(n)[:2], zs)); P[n] = cam.line(*g(n)[:2], [ZREG[part]])[0]
        if g(s + 'kn')[3] > vis and g(s + 'an')[3] > vis:
            zs = np.arange(ZR['kn'][0], ZR['kn'][1] + 0.5, 1.0); cand[s + 'kn'] = (zs, cam.line(*g(s + 'kn')[:2], zs)); P[s + 'kn'] = cam.line(*g(s + 'kn')[:2], [ZREG['kn']])[0]
            if s in planted: P[s + 'an'] = cam.line(*g(s + 'an')[:2], [Z_AN])[0]; fixed.add(s + 'an')
            else: zs = np.arange(ZR['an'][0], ZR['an'][1] + 0.5, 1.0); cand[s + 'an'] = (zs, cam.line(*g(s + 'an')[:2], zs)); P[s + 'an'] = cam.line(*g(s + 'an')[:2], [ZREG['an']])[0]
    sc = float(np.linalg.norm(P['lhip'] - cam.C)) / cam.c['f']; zmp = {n: q[IDX[n], 2] * sc for n in ('lsh', 'rsh', 'lhip', 'rhip', 'lkn', 'rkn', 'lan', 'ran')}
    bones = []   # (a, b, 길이, 무게, 종류: 'eq' 같아야 / 'le' 넘지 않아야)
    for s in 'lr':
        if s + 'kn' in P: bones += [(s + 'kn', s + 'an', L['shin'], W['shin'], 'eq'), (s + 'hip', s + 'kn', L['thigh'], W['thigh'], 'eq')]
        bones.append((s + 'sh', s + 'hip', L['trunk'], W['trunk'], 'eq'))
        if s + 'wr' in P: bones.append((s + 'sh', s + 'wr', arm, W['arm'], 'le'))
    bones += [('lhip', 'rhip', L['pelvis'], W['pelvis'], 'eq'), ('lsh', 'rsh', L['shw'], W['shw'], 'eq')]
    pairs = [(s + a, s + b) for s in 'lr' for a, b in (('sh', 'hip'), ('hip', 'kn'), ('kn', 'an')) if s + a in P and s + b in P] + [('lhip', 'rhip'), ('lsh', 'rsh')]
    def cost_for(n, Pc):
        c = np.zeros(len(Pc))
        for a, b, Lb, w, kind in bones:
            if n == a or n == b:
                o = P[b if n == a else a]; d = np.linalg.norm(Pc - o[None], axis=1) - Lb; c += w * (np.maximum(d, 0) ** 2 if kind == 'le' else d ** 2)
        for a, b in pairs:
            if n == a or n == b:
                o = b if n == a else a; sg = 1 if n == a else -1; r = sg * (cam.depth(Pc) - cam.depth(P[o])) - (zmp[a] - zmp[b]); c += W['mp'] * r ** 2
        return c
    for _ in range(sweeps):
        for n in ('lsh', 'rsh', 'lhip', 'rhip', 'lkn', 'rkn', 'lan', 'ran'):
            if n not in cand: continue
            zs, Pc = cand[n]; part = n[1:]; c = cost_for(n, Pc) + W['reg'] * (zs - ZREG[part]) ** 2; P[n] = Pc[int(np.argmin(c))]
    res = {f'{a}-{b}': float(np.linalg.norm(P[a] - P[b]) - Lb) for a, b, Lb, w, kind in bones}; return P, res
if __name__ == '__main__':
    root, pdir, out = sys.argv[1:4]; only = sys.argv[4].split(',') if len(sys.argv) > 4 else None; HT = heights(root); n = 0
    with open(out, 'w') as fo:
        for p, route, d in videos(root):
            if only and f'{p}_{route}' not in only: continue
            fn = os.path.join(pdir, f'{p}_{route}.npz')
            if not os.path.exists(fn): continue
            z = np.load(fn); cam = Cam(solve_cam(d, route)); h = HT[pid(p)]; hs = holds(d, route); us = usage(d, route)
            for f, q in zip(z['frames'], z['px']):
                f = int(f); con = {u['limb']: u['hold'] for u in us if u['a'] <= f <= u['b']}; HP = {}
                for l, hid in con.items():
                    if hid not in ('w', 'x', '0'): k = hs[int(hid)]; HP[l] = np.array([k['cx'], k['top'] if l[1] == 'f' else k['cy'], 0.0])
                planted = {l[0] for l in con if l[1] == 'f'}
                P, res = fit(cam, q, h, HP, planted); legs = tuple(s for s in 'lr' if s + 'kn' in P)
                C2 = {l: (v + np.array([0, 0, Z_WR if l[1] == 'h' else 5.0])) for l, v in HP.items()}
                m = metrics(P, C2, h, SEG, legs)
                fo.write(json.dumps(dict(v=f'{p}_{route}', f=f, h=h, con=con, res={k: round(v, 1) for k, v in res.items()}, m=m, J={k: v.round(1).tolist() for k, v in P.items()}, vis={k: round(float(q[IDX[k], 3]), 2) for k in ('lkn', 'rkn', 'lan', 'ran', 'lel', 'rel')}), ensure_ascii=False) + '\n'); n += 1
    print('프레임', n, '→', out)
