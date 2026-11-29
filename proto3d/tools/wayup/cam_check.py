# 영상마다 카메라(초점 고정 605px — 격자 350점 영상에서 구한 값)를 풀어 자리·되맞춤 오차를 본다
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ann_load import *; import cam as cm
F0 = 605.0 * float(os.environ.get('F_K', 1))
def solve_cam(folder, route, f=F0):
    b = json.load(open(os.path.join(folder, f'{route}_bolt_holes.json'))); img = np.array(b['img_coords'], np.float64); H, _ = homog(folder, route)
    obj = np.array([[*to_unit(H, *p), 0.0] for p in img]); K = np.array([[f, 0, 360], [0, f, 640], [0, 0, 1.0]])
    ok, rv, tv = cv2.solvePnP(obj, img, K, None, flags=cv2.SOLVEPNP_ITERATIVE if len(img) > 4 else cv2.SOLVEPNP_IPPE)
    R = cv2.Rodrigues(rv)[0]; t = tv.ravel(); C = -R.T @ t; pr = cv2.projectPoints(obj, rv, tv, K, None)[0].reshape(-1, 2); err = np.linalg.norm(pr - img, axis=1).max()
    return dict(f=f, R=R, t=t, C=C, cx=360.0, cy=640.0, err=err, H=H)
if __name__ == '__main__':
    for p, route, d in videos(sys.argv[1]):
        H, _ = homog(d, route); c0 = cm.camera(H); c = solve_cam(d, route)
        print(f'{p}_{route}: 호모그래피만으로 푼 초점 {c0["fb"]:.0f}/{c0["fa"]:.0f} · 초점 605로 푼 카메라 자리(단위) {c["C"].round(0)} · 되맞춤 오차 {c["err"]:.1f}px · 벽 바닥(화면 아래 가운데) 쪽 보는 높이 {c["C"][1] * UNIT_CM:.0f}cm 거리 {c["C"][2] * UNIT_CM:.0f}cm')
