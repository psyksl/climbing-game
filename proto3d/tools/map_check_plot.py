# p3d-0.22.11 맵 검사기 결과 그림(GPT 요청 묶음용) — test/map_check.mjs의 OUT JSON을 읽어 앞에서 본 그림 한 장.
#   점: 찾은 자세(초록 = 정상까지 이어짐 · 회색 = 막힘) · 빨간 X = 막힌 곳 중 높은 것 · 파란 선 = 가장 짧은 길 · 점선 = 높이 경계와 통로 수.
#   뒤 그림: 충돌 상자(앞에서 본 모양 — Blender Z-up 좌표의 x·z).
# 사용: python3 -I tools/map_check_plot.py <결과.json> <alley-collision.json> <출력.png> [제목]   (같은 폴더의 alley-map.json 접촉 상자도 그림)
import json, sys
from collections import deque
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib import font_manager

for f in font_manager.findSystemFonts():
    if 'wqy' in f.lower() or 'noto' in f.lower() and 'cjk' in f.lower():
        font_manager.fontManager.addfont(f)
plt.rcParams['font.family'] = ['WenQuanYi Zen Hei', 'DejaVu Sans']
import logging
logging.getLogger('matplotlib.font_manager').setLevel(logging.ERROR)

res, coll, out = sys.argv[1:4]
title = sys.argv[4] if len(sys.argv) > 4 else ''
d = json.load(open(res))
boxes = json.load(open(coll))['boxes']
# 같은 폴더의 alley-map.json 접촉 상자도 뒤 그림에 더함(R8처럼 몸 충돌 상자가 몇 개뿐인 맵)
import os
_m = os.path.join(os.path.dirname(coll), 'alley-map.json')
if os.path.exists(_m):
    boxes = boxes + json.load(open(_m)).get('features', [])
N, E = d['nodes'], d['edges']

# 가장 짧은 길: 처음 자세(0)에서 정상 자세까지 이동 수가 가장 적은 길
adj = {}
for e in E:
    adj.setdefault(e['a'], []).append(e['b'])
prev, q, goal = {0: None}, deque([0]), None
while q:
    a = q.popleft()
    if N[a].get('summit'):
        goal = a
        break
    for b in adj.get(a, []):
        if b not in prev:
            prev[b] = a
            q.append(b)
path = []
while goal is not None:
    path.append(goal)
    goal = prev[goal]
path.reverse()

fig, ax = plt.subplots(figsize=(13, 11), dpi=110)
for b in boxes:
    x0, x1, y0, y1 = b['min'][0], b['max'][0], b['min'][2], b['max'][2]
    if y1 < -0.1 or x1 - x0 > 45:
        continue
    ax.add_patch(plt.Rectangle((x0, y0), x1 - x0, y1 - y0, fill=True, fc='#ece8e0', ec='#b9b2a5', lw=0.4, zorder=0))

# UP=1이면 내려가지 않고 정상까지(map_check.mjs의 up · bandsUp — p3d-0.22.12)
UP = os.environ.get('UP') == '1' and 'bandsUp' in d
live = [n for n in N if (n.get('up') if UP else n['live'])]
dead = [n for n in N if not (n.get('up') if UP else n['live'])]
ax.scatter([n['pos'][0] for n in dead], [n['pos'][1] for n in dead], s=6, c='#9a9a9a', label=f'막힌 자세 {len(dead)}', zorder=2)
ax.scatter([n['pos'][0] for n in live], [n['pos'][1] for n in live], s=6, c='#2e9b4f', label=f'정상까지 이어진 자세 {len(live)}', zorder=3)
top_dead = sorted([n for n in dead if n['kind'] == 'wall'], key=lambda n: -n['top'])[:8]
ax.scatter([n['pos'][0] for n in top_dead], [n['pos'][1] for n in top_dead], s=90, marker='x', c='#d62728', lw=2, label='막힌 곳(높은 순 8)', zorder=5)
if path:
    ax.plot([N[i]['pos'][0] for i in path], [N[i]['pos'][1] for i in path], '-', c='#1f5fbf', lw=1.6, label=f'가장 짧은 길(이동 {len(path) - 1})', zorder=4)
summ = [n for n in N if n.get('summit')]
ax.scatter([n['pos'][0] for n in summ], [n['pos'][1] for n in summ], s=160, marker='*', c='#f2b01e', ec='k', label='정상(지붕 26m)', zorder=6)

xs = [n['pos'][0] for n in N]
xmin, xmax = min(xs) - 3, max(xs) + 3
for b in d['bandsUp' if UP else 'bands']:
    ax.axhline(b['h'], ls='--', c='#555', lw=0.7, zorder=1)
    ax.text(xmax - 0.2, b['h'] + 0.15, f"{b['h']}m · 통로 {b['n']}", ha='right', va='bottom', fontsize=10, color='#222',
            bbox=dict(fc='white', ec='none', alpha=0.8, pad=1))
ax.set_xlim(xmin, xmax)
ax.set_ylim(-1, 29)
ax.set_aspect('equal')
ax.set_xlabel('x (m) — 앞(남쪽)에서 본 가로')
ax.set_ylabel('높이 (m) — 몸(골반 아래) 자리')
ax.set_title(title or '맵 검사기 — 앞에서 본 그림')
ax.legend(loc='upper left', fontsize=9, framealpha=0.9)
fig.tight_layout()
fig.savefig(out, bbox_inches='tight', pad_inches=0.15)
print('그림', out, '· 가장 짧은 길 이동', len(path) - 1)
