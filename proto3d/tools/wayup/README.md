# 실제 등반 영상 자료의 분석 도구 (p3d-0.16.3 뒤, 2026-11-29)

자료: *The Way Up: A Dataset for Hold Usage Detection in Sport Climbing* (Anna Maschek, David Schedl, 2025) · DOI 10.5281/zenodo.15196867 · CC BY 4.0.
**자료(영상·주석)는 저장소에 넣지 않는다.** 이 폴더에는 그것을 읽어 수치를 내는 도구만 있다. 결과는 `proto3d/docs/등반_영상_분석_2026-11-29.md`.
자세 추정 모델(MediaPipe Pose Landmarker heavy의 `.task` 파일)도 넣지 않는다 — 따로 받아 경로를 준다.

받은 파일은 믿지 않는 자료로 다룬다: 새 빈 폴더에 풀고, 도구는 다른 폴더에서 `python3 -I`로 돌리며 경로를 인자로 준다.

| 도구 | 하는 일 |
|---|---|
| `unzip_keep.py` | 나눠 받은 압축을 이어 붙인 파일에서 폴더 구조를 지켜 푼다(검사합 확인) |
| `ann_load.py` | 주석 읽기. 벽 좌표의 단위 보정(`UNIT_CM` = 1.43), 위 두 점이 바뀐 볼트 좌표 고침, 격자 350점 영상(p2a green) 처리 |
| `ann_stats.py <자료> <out>` | 주석만으로: 붙어 있는 손·발의 수, 자세의 크기, 발을 올리는/손이 잡는 순간의 수치 |
| `cam.py` · `cam_check.py <자료>` | 호모그래피 → 카메라(초점 605px 고정), 영상마다의 카메라 자리와 되맞춤 오차 |
| `pose_lib.py` · `pose_run.py <참가자 폴더> <route> <모델> <out.npz> [간격]` | 등반자 둘레를 잘라 3배로 키워 자세 추정, 프레임마다의 관절(화면 좌표)을 저장 |
| `pose_len.py <자료> <npz 폴더>` | 화면에 보이는 뼈 길이로 축척·몸 비율 확인 |
| `pose_fit.py <자료> <npz 폴더> <out.jsonl> [영상,…]` | 관절의 깊이(벽에서의 거리)를 뼈 길이·팔 닿는 범위·깊이 순서로 맞춰 3차원 자리와 자세 수치를 낸다(**추정**). 환경 변수 `Z_AN`·`F_K`·`LEN_K`·`TRUNK_K`·`W_MP`·`W_REG`·`REG_D`로 가정을 바꿔 민감도를 본다 |
| `fit_q.py <out.jsonl>` | 맞춤의 남은 오차와 깊이 분포 |
| `metrics.py` | 관절 자리 → 자세 수치. 사람과 게임이 같은 함수를 쓴다 |
| `game_pose.mjs` | 게임: 봇이 오른 입력(`gym_bot`의 `REC`)을 다시 틀어 벽에 붙은 동안의 관절 자리를 적는다(`SRC`·`REC`·`OUT`·`EVERY`). `RISE=360`이면 가만히 있는 상태마다 W를 3초 누른 뒤의 자세 |
| `game_metrics.py <out.jsonl> <in.jsonl…>` | 게임 표본에 같은 자세 수치를 붙인다 |
| `compare.py <사람.jsonl> <게임.jsonl>` | 사람 대 게임의 표 |
| `cond.py <사람.jsonl> <게임.jsonl…>` | 같은 발 자리에서의 무릎 방향 |
| `leg_ext.mjs` | ② W를 3초 눌렀을 때 디딘 다리가 어디까지 펴지고 무엇이 멈추는가(`SRC`·`REC`·`OPT`·`SW`) |
| `hip_over.mjs` | ③ 한 발로 선 상태의 골반–디딘 발 옆 거리(켬·끔) |
| `foot_rise.mjs` · `fr_sum.py` | ④ 직접 보낸 발을 얼마나 높이 디디나(다리 길이 안의 발판 모두). `fr_sum.py <폴더> <이름…>`로 높이별 표 |
| `leg_dbg_patch.py <고정 사본>` · `fr_diag.mjs` · `fd_cls.py` · `fd_sum.py` | ④의 거부를 뜯어보기: 고정 사본에 진단 갈고리를 넣고(`src`는 고치지 않는다), 발마다 고관절 판정의 항목별 값과 목표의 자리를 적는다. `RISEW=180`이면 W를 1.5초 누른 뒤에 보낸다. `fd_cls.py`는 목표의 자리(보통 · 고관절보다 위 · 바로 옆 · 엇갈림)로 나눠 센다 |
| `hip_still.mjs <빌드.html> <REC.json> <T,…> <폴더>` | ③ 한 발 골반 끔·켬의 뒤·옆 그림(화면 빌드에서 봇 입력을 다시 틀어) |
| `hb_trace.mjs` | 짧은 구간의 길 하나를 돌리며 0.25초마다 몸의 옆 자리 · 몸 빼기 · 접촉을 적는다(`SRC`·`ROUTE`·`SW`) |
