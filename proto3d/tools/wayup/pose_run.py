# 한 영상을 STEP 프레임마다 자세 추정해 저장(npz: frames, px[N,33,4], box[N,4]). 사용: pose_run.py <참가자 폴더> <route> <모델> <out.npz> [STEP=5]
import sys, os, time; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pose_lib import *
d, route, model, out = sys.argv[1:5]; step = int(sys.argv[5]) if len(sys.argv) > 5 else 5
hs = holds(d, route); us = usage(d, route); lm = landmarker(model); cap = cv2.VideoCapture(os.path.join(d, route + '.mp4')); a0 = min(u['a'] for u in us); b0 = max(u['b'] for u in us)
F, P, B = [], [], []; f = 0; t0 = time.time(); prev = None; miss = 0
while True:
    ok, fr = cap.read()
    if not ok or f > b0: break
    if f >= a0 and (f - a0) % step == 0:
        box = climber_box(hs, us, f) or prev
        if box:
            r = detect(lm, fr, box)
            if r is None and prev is not None: r = detect(lm, fr, prev)
            if r is not None:
                px = r[0]; F.append(f); P.append(px); B.append(box)
                # 다음 프레임의 대체 상자: 찾은 몸 둘레
                xs, ys = px[11:29, 0], px[11:29, 1]; prev = (int(max(0, xs.min() - 110)), int(max(0, ys.min() - 150)), int(min(720, xs.max() + 110)), int(min(1280, ys.max() + 110)))
            else: miss += 1
    f += 1
np.savez_compressed(out, frames=np.array(F), px=np.array(P), box=np.array(B)); print(f'{os.path.basename(d)}_{route}: 찾음 {len(F)} · 못 찾음 {miss} · {time.time() - t0:.0f}초', flush=True); os._exit(0)
