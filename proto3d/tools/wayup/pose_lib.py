# 영상 프레임에서 등반자 둘레를 잘라 키워 자세 추정(MediaPipe Pose Landmarker heavy — 추정값이지 측정이 아니다. 뒤에서 찍힌 작은 사람)
import os, sys, numpy as np, cv2, mediapipe as mp
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ann_load import *
NAMES = ['nose', 'lei', 'le', 'leo', 'rei', 're', 'reo', 'lear', 'rear', 'ml', 'mr', 'lsh', 'rsh', 'lel', 'rel', 'lwr', 'rwr', 'lpk', 'rpk', 'lix', 'rix', 'lth', 'rth', 'lhip', 'rhip', 'lkn', 'rkn', 'lan', 'ran', 'lhe', 'rhe', 'lft', 'rft']
IDX = {n: i for i, n in enumerate(NAMES)}
BONES = [('lsh', 'rsh'), ('lsh', 'lel'), ('lel', 'lwr'), ('rsh', 'rel'), ('rel', 'rwr'), ('lsh', 'lhip'), ('rsh', 'rhip'), ('lhip', 'rhip'), ('lhip', 'lkn'), ('lkn', 'lan'), ('rhip', 'rkn'), ('rkn', 'ran'), ('lan', 'lft'), ('ran', 'rft')]
def landmarker(model):
    BO = mp.tasks.BaseOptions; V = mp.tasks.vision
    return V.PoseLandmarker.create_from_options(V.PoseLandmarkerOptions(base_options=BO(model_asset_path=model), running_mode=V.RunningMode.IMAGE, num_poses=1, min_pose_detection_confidence=0.3, min_pose_presence_confidence=0.3))
def climber_box(hs, us, f, W=720, Hh=1280, pad=(150, 210)):
    pts = [hs[int(u['hold'])]['px'] for u in us if u['a'] <= f <= u['b'] and u['hold'] not in ('w', 'x', '0')]
    if not pts: return None
    xs = [p[0] for p in pts]; ys = [p[1] for p in pts]; cx = (min(xs) + max(xs)) / 2; cy = (min(ys) + max(ys)) / 2
    hw = max(pad[0], (max(xs) - min(xs)) / 2 + 100); hh = max(pad[1], (max(ys) - min(ys)) / 2 + 120)
    x0, y0, x1, y1 = int(max(0, cx - hw)), int(max(0, cy - hh)), int(min(W, cx + hw)), int(min(Hh, cy + hh)); return x0, y0, x1, y1
def detect(lm, frame, box, scale=3):
    x0, y0, x1, y1 = box; crop = cv2.resize(frame[y0:y1, x0:x1], None, fx=scale, fy=scale, interpolation=cv2.INTER_CUBIC)
    r = lm.detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=np.ascontiguousarray(cv2.cvtColor(crop, cv2.COLOR_BGR2RGB))))
    if not r.pose_landmarks: return None
    L = r.pose_landmarks[0]; Wc, Hc = crop.shape[1], crop.shape[0]
    px = np.array([[x0 + l.x * Wc / scale, y0 + l.y * Hc / scale, l.z * Wc / scale, l.visibility] for l in L])
    wl = np.array([[l.x, l.y, l.z] for l in r.pose_world_landmarks[0]]) if r.pose_world_landmarks else None
    return px, wl
def draw(frame, px, box=None, scale=3):
    x0, y0, x1, y1 = box if box else (0, 0, frame.shape[1], frame.shape[0]); im = cv2.resize(frame[y0:y1, x0:x1], None, fx=scale, fy=scale, interpolation=cv2.INTER_CUBIC)
    P = lambda n: (int((px[IDX[n], 0] - x0) * scale), int((px[IDX[n], 1] - y0) * scale))
    for a, b in BONES: cv2.line(im, P(a), P(b), (0, 255, 255) if a[0] == 'l' and b[0] == 'l' else (255, 128, 0) if a[0] == 'r' and b[0] == 'r' else (255, 255, 255), 2)
    for n in ('lwr', 'lel', 'lkn', 'lan'): cv2.circle(im, P(n), 4, (0, 0, 255), -1)
    for n in ('rwr', 'rel', 'rkn', 'ran'): cv2.circle(im, P(n), 4, (0, 255, 0), -1)
    return im
