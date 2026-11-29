# 호모그래피(벽면 Z=0) → 카메라(초점·자세·자리). 주점 = 화면 가운데, 정사각 화소로 둔다
import numpy as np
def camera(Hi2w, W=720, Hh=1280):
    Hw2i = np.linalg.inv(Hi2w); cx, cy = W / 2, Hh / 2
    Tm = np.array([[1, 0, -cx], [0, 1, -cy], [0, 0, 1.0]]); G = Tm @ Hw2i; g1, g2, g3 = G[:, 0], G[:, 1], G[:, 2]
    # r1·r2 = 0: g1x g2x + g1y g2y + f² g1z g2z = 0 ; |r1| = |r2|: (g1x²+g1y²−g2x²−g2y²) + f²(g1z²−g2z²) = 0
    fa = -(g1[0] * g2[0] + g1[1] * g2[1]) / (g1[2] * g2[2]) if abs(g1[2] * g2[2]) > 1e-18 else np.nan
    fb = -((g1[0]**2 + g1[1]**2) - (g2[0]**2 + g2[1]**2)) / (g1[2]**2 - g2[2]**2)
    f2 = fb if fb > 0 else fa; f = np.sqrt(f2); Ki = np.diag([1 / f, 1 / f, 1.0])
    a1, a2, a3 = Ki @ g1, Ki @ g2, Ki @ g3; s = 1 / np.sqrt(np.linalg.norm(a1) * np.linalg.norm(a2)); r1, r2, t = a1 * s, a2 * s, a3 * s
    if t[2] < 0: r1, r2, t = -r1, -r2, -t
    r3 = np.cross(r1, r2); R = np.stack([r1, r2, r3], 1); U, _, Vt = np.linalg.svd(R); R = U @ Vt; C = -R.T @ t
    return dict(f=f, fa=np.sqrt(fa) if fa > 0 else np.nan, fb=np.sqrt(fb) if fb > 0 else np.nan, R=R, t=t, C=C, cx=cx, cy=cy)
def ray(cam, px, py): d = cam['R'].T @ np.array([(px - cam['cx']) / cam['f'], (py - cam['cy']) / cam['f'], 1.0]); return cam['C'], d
def hit_plane(cam, px, py, axis, val): C, d = ray(cam, px, py); s = (val - C[axis]) / d[axis]; return C + s * d
def project(cam, P): q = cam['R'] @ np.asarray(P, float) + cam['t']; return cam['cx'] + cam['f'] * q[0] / q[2], cam['cy'] + cam['f'] * q[1] / q[2]
