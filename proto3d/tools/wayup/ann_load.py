# The Way Up 자료(Maschek·Schedl 2025, CC BY 4.0, DOI 10.5281/zenodo.15196867)의 주석 읽기 — 손발이 쓴 홀드를 벽 좌표(cm)로
import json, csv, os, numpy as np, cv2
def homog(folder, route):
    b = json.load(open(os.path.join(folder, f'{route}_bolt_holes.json')))
    img = np.array(b['img_coords'], np.float64); wc = np.array(b['world_coords'], np.float64)[:, :2]
    # 자료의 world_coords는 위의 두 점이 서로 바뀌어 있다(나비넥타이 꼴의 변환이 된다) — 화면에서 왼쪽인 점을 x=0으로 고쳐 다시 구한다
    if len(img) > 4: return cv2.findHomography(img.astype(np.float32), wc.astype(np.float32))[0], None
    order = np.argsort(img[:, 1]); top = sorted(order[:2], key=lambda i: img[i, 0]); bot = sorted(order[2:], key=lambda i: img[i, 0])
    W = wc[:, 0].max(); Hh = wc[:, 1].max()
    src = np.array([img[bot[0]], img[bot[1]], img[top[0]], img[top[1]]], np.float32); dst = np.array([[0, 0], [W, 0], [0, Hh], [W, Hh]], np.float32)
    return cv2.getPerspectiveTransform(src, dst), np.array(b.get('homography_mat', np.eye(3)))
# 자료의 벽 좌표 단위(가로 135 · 세로 510)는 cm가 아니다: 격자 350점으로 보정한 카메라에서 바닥에 선 참가자의 키(p2a 171cm → 117.5단위, p3 180cm → 129단위)로 재면 1단위 ≈ 1.41~1.46cm
#   (자료 설명의 벽 높이 8.5m ÷ 화면의 벽 563단위 = 1.51). 1.43을 쓴다(±4%쯤의 불확실)
UNIT_CM = 1.43
def to_unit(H, x, y):
    p = H @ np.array([x, y, 1.0]); return p[0] / p[2], p[1] / p[2]
def to_wall(H, x, y):
    p = H @ np.array([x, y, 1.0]); return UNIT_CM * p[0] / p[2], UNIT_CM * p[1] / p[2]
def holds(folder, route):
    H, _ = homog(folder, route); r = json.load(open(os.path.join(folder, f'{route}_routeAnnotation.json')))['holds']; out = []
    for i, h in enumerate(r):
        x1, y1, x2, y2 = h['topLeftCorner']['x'], h['topLeftCorner']['y'], h['bottomRightCorner']['x'], h['bottomRightCorner']['y']
        cx, cy = to_wall(H, (x1 + x2) / 2, (y1 + y2) / 2); tx, ty = to_wall(H, (x1 + x2) / 2, y1); lx, _ = to_wall(H, x1, (y1 + y2) / 2); rx, _ = to_wall(H, x2, (y1 + y2) / 2)
        out.append(dict(id=i, cx=cx, cy=cy, top=ty, w=abs(rx - lx), h=abs(ty - to_wall(H, (x1 + x2) / 2, y2)[1]), foot=h['isFoothold'], px=((x1 + x2) / 2, (y1 + y2) / 2), box=(x1, y1, x2, y2)))
    return out
def usage(folder, route):
    rows = []
    with open(os.path.join(folder, f'{route}_holdUsage.csv')) as f:
        rd = csv.reader(f); next(rd)
        for r in rd:
            if not r or not r[0].strip(): continue
            k = r[0].strip(); limb, hid = k[:2], k[2:].strip(); occ = []
            if not hid.isdigit() and hid != 'w': hid = 'x'   # '(wrong hold)' — 코스 밖 홀드: 자리 모름
            for seg in (r[3] if len(r) > 3 else '').split(','):
                seg = seg.strip()
                if '-' in seg: a, b = seg.split('-'); occ.append((int(a), int(b)))
            rows.append(dict(limb=limb, hold=hid, a=int(r[1]), b=int(r[2]), occ=occ))
    return rows
def videos(root):
    for p in sorted(os.listdir(root), key=lambda s: (int(''.join(c for c in s if c.isdigit()) or 0), s)):
        d = os.path.join(root, p)
        if not os.path.isdir(d): continue
        for route in ('green', 'orange'):
            if os.path.exists(os.path.join(d, f'{route}_holdUsage.csv')): yield p, route, d
def heights(root):
    out = {}
    with open(os.path.join(root, 'participant_form_data.csv')) as f:
        rd = csv.reader(f); next(rd)
        for r in rd:
            if r and r[0].strip().isdigit(): out[int(r[0])] = float(r[2])
    return out
