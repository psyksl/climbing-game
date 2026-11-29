import json, sys, numpy as np
R = [json.loads(l) for l in open(sys.argv[1])]; print('프레임', len(R))
keys = sorted({k.split('-')[0][1:] + '-' + k.split('-')[1][1:] for r in R for k in r['res']})
for kk in keys:
    a = np.array([v for r in R for k, v in r['res'].items() if k.split('-')[0][1:] + '-' + k.split('-')[1][1:] == kk]); print(f'  뼈 {kk}: 남은 오차(cm) 5/50/95 = {np.percentile(a, 5):.1f} / {np.median(a):.1f} / {np.percentile(a, 95):.1f} · |오차| 5cm 넘게 {100 * np.mean(np.abs(a) > 5):.0f}%')
def pc(k, cond=lambda r: True):
    a = np.array([r['m'][k] for r in R if k in r['m'] and cond(r)], float); return f"  {k}: n={len(a)} · " + ' / '.join(f'{np.percentile(a, q):.1f}' for q in (5, 25, 50, 75, 95)) if len(a) else f'  {k}: -'
for k in ['hip_out', 'sh_out', 'trunk_back', 'pelvis_yaw', 'sh_yaw', 'l_knee', 'r_knee', 'l_thigh_up', 'l_knee_side', 'l_knee_wall', 'l_leg_ext', 'l_arm_ext', 'r_arm_ext']: print(pc(k))
for part in ('sh', 'hip', 'kn'):
    a = np.array([r['J'][s + part][2] for r in R for s in 'lr' if s + part in r['J']]); print(f'  {part} z: 5/50/95 = {np.percentile(a, 5):.0f}/{np.median(a):.0f}/{np.percentile(a, 95):.0f} · 범위 끝에 걸린 것 {100 * np.mean((a <= {"sh": 12, "hip": 12, "kn": 5}[part] + 0.5) | (a >= {"sh": 70, "hip": 65, "kn": 80}[part] - 0.5)):.0f}%')
