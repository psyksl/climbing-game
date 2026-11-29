# 관절 자리(벽 좌표 cm) → 자세 수치. 사람(추정)과 게임이 같은 함수를 쓴다. J: lsh rsh lhip rhip lkn rkn lan ran (+lwr rwr), HP: 붙어 있는 손발의 접점 {lh,rh,lf,rf: [x,y,z]}
import numpy as np
def ang(a, b, c):
    u, v = a - b, c - b; return float(np.degrees(np.arccos(np.clip(u @ v / (np.linalg.norm(u) * np.linalg.norm(v) + 1e-9), -1, 1))))
def metrics(J, HP, h, seg, legs=('l', 'r')):
    J = {k: np.asarray(v, float) for k, v in J.items()}; HP = {k: np.asarray(v, float) for k, v in HP.items()}; m = {}
    hc = (J['lhip'] + J['rhip']) / 2; sc = (J['lsh'] + J['rsh']) / 2
    ref = [J[s + 'wr'][2] for s in 'lr' if s + 'h' in HP and s + 'wr' in J] + [J[s + 'an'][2] for s in 'lr' if s + 'f' in HP and s + 'an' in J]
    m['hip_out'] = hc[2]; m['sh_out'] = sc[2]
    if ref: m['hip_out_rel'] = hc[2] - float(np.mean(ref)); m['sh_out_rel'] = sc[2] - float(np.mean(ref))
    m['trunk_side'] = float(np.degrees(np.arctan2(sc[0] - hc[0], sc[1] - hc[1])))
    m['trunk_back'] = float(np.degrees(np.arctan2(sc[2] - hc[2], np.hypot(sc[0] - hc[0], sc[1] - hc[1]))))   # + = 어깨가 골반보다 벽에서 멀다(젖힘)
    m['pelvis_roll'] = float(np.degrees(np.arctan2(J['rhip'][1] - J['lhip'][1], J['rhip'][0] - J['lhip'][0])))
    m['pelvis_yaw'] = float(np.degrees(np.arctan2(J['rhip'][2] - J['lhip'][2], J['rhip'][0] - J['lhip'][0])))
    m['sh_yaw'] = float(np.degrees(np.arctan2(J['rsh'][2] - J['lsh'][2], J['rsh'][0] - J['lsh'][0])))
    m['sh_w2d'] = float(np.linalg.norm((J['rsh'] - J['lsh'])[:2]) / h); m['hip_w2d'] = float(np.linalg.norm((J['rhip'] - J['lhip'])[:2]) / h)
    for s, sx in (('l', -1), ('r', 1)):
        if s in legs and s + 'kn' in J and s + 'an' in J:
            H_, K_, A_ = J[s + 'hip'], J[s + 'kn'], J[s + 'an']; t = K_ - H_; tl = np.linalg.norm(t) + 1e-9
            m[s + '_knee'] = ang(H_, K_, A_); m[s + '_thigh_up'] = float(np.degrees(np.arcsin(np.clip(t[1] / tl, -1, 1))))
            m[s + '_knee_side'] = float(sx * t[0] / tl); m[s + '_knee_wall'] = float(t[2] / tl)
            m[s + '_hip_over_foot'] = float((H_[1] - A_[1]) / h); m[s + '_foot_side'] = float(sx * (A_[0] - hc[0]) / h)
            m[s + '_leg_ext'] = float(np.linalg.norm(H_ - A_) / ((seg['thigh'] + seg['shin']) * h)); m[s + '_planted'] = 1.0 if s + 'f' in HP else 0.0
        if s + 'h' in HP and s + 'wr' in J:
            W_ = J[s + 'wr']; m[s + '_arm_ext'] = float(np.linalg.norm(W_ - J[s + 'sh']) / ((seg['upper'] + seg['fore']) * h))
            m[s + '_hand_over_sh'] = float((W_[1] - J[s + 'sh'][1]) / h); m[s + '_hand_side'] = float(sx * (W_[0] - J[s + 'sh'][0]) / h)
    fy = [HP[l][1] for l in ('lf', 'rf') if l in HP]; hy = [HP[l][1] for l in ('lh', 'rh') if l in HP]; fx = [HP[l][0] for l in ('lf', 'rf') if l in HP]
    if fy: m['hip_over_lowfoot'] = float((hc[1] - min(fy)) / h); m['hip_over_topfoot'] = float((hc[1] - max(fy)) / h)
    if hy: m['hip_below_tophand'] = float((max(hy) - hc[1]) / h); m['sh_below_tophand'] = float((max(hy) - sc[1]) / h)
    if len(fx) == 2: m['hip_between_feet'] = float((hc[0] - min(fx)) / max(1.0, max(fx) - min(fx))); m['foot_spread'] = float((max(fx) - min(fx)) / h); m['foot_dy'] = float(abs(fy[0] - fy[1]) / h)
    elif len(fx) == 1: m['hip_off_foot'] = float(abs(hc[0] - fx[0]) / h)
    m['n_hand'] = float(len(hy)); m['n_foot'] = float(len(fy)); return {k: round(float(v), 4) for k, v in m.items()}
